use argon2::{
    Algorithm, Argon2, Params, Version,
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use chacha20poly1305::{
    ChaCha20Poly1305, Nonce,
    aead::{Aead, KeyInit},
};
use data_encoding::BASE32_NOPAD;
use hmac::{Hmac, Mac};
use rand::{RngCore, rngs::OsRng};
use sha1::Sha1;
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

use fightfor_domain::{DomainError, DomainResult};

type HmacSha256 = Hmac<Sha256>;
type HmacSha1 = Hmac<Sha1>;

pub fn hash_password(
    password: &str,
    memory_kib: u32,
    iterations: u32,
    parallelism: u32,
) -> DomainResult<String> {
    let params = Params::new(memory_kib, iterations, parallelism, None)
        .map_err(|e| DomainError::Internal(format!("Invalid Argon2 params: {e}")))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let salt = SaltString::generate(&mut OsRng);
    argon2
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| DomainError::Internal(format!("Password hashing failed: {e}")))
}

pub fn verify_password(password: &str, encoded_hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(encoded_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

/// Generates a 256-bit cryptographically secure opaque token (URL-safe base64, no padding).
pub fn generate_opaque_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

pub fn hash_token_sha256(raw_token: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(raw_token.as_bytes());
    hasher.finalize().into()
}

pub fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}

pub fn hmac_sha256_hex(secret: &[u8], body: &[u8]) -> DomainResult<String> {
    let mut mac = <HmacSha256 as Mac>::new_from_slice(secret)
        .map_err(|_| DomainError::Internal("Invalid HMAC key.".to_string()))?;
    mac.update(body);
    Ok(hex::encode(mac.finalize().into_bytes()))
}

pub fn constant_time_eq_hex(a: &str, b: &str) -> bool {
    let a_norm = a.trim().to_ascii_lowercase();
    let b_norm = b.trim().to_ascii_lowercase();
    if a_norm.len() != b_norm.len() {
        return false;
    }
    a_norm.as_bytes().ct_eq(b_norm.as_bytes()).into()
}

/// Verifies Razorpay webhook HMAC-SHA256 signature against the exact raw request body.
pub fn verify_razorpay_signature(secret: &str, raw_body: &[u8], provided_signature: &str) -> bool {
    if secret.is_empty() || provided_signature.is_empty() {
        return false;
    }
    let Ok(expected) = hmac_sha256_hex(secret.as_bytes(), raw_body) else {
        return false;
    };
    constant_time_eq_hex(&expected, provided_signature)
}

pub fn encrypt_secret(key: &[u8; 32], plaintext: &[u8]) -> DomainResult<(Vec<u8>, Vec<u8>)> {
    let cipher = ChaCha20Poly1305::new(key.into());
    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|_| DomainError::Internal("Encryption failed.".to_string()))?;
    Ok((ciphertext, nonce_bytes.to_vec()))
}

pub fn decrypt_secret(
    key: &[u8; 32],
    ciphertext: &[u8],
    nonce_bytes: &[u8],
) -> DomainResult<Vec<u8>> {
    if nonce_bytes.len() != 12 {
        return Err(DomainError::Internal(
            "Invalid ciphertext nonce length.".to_string(),
        ));
    }
    let cipher = ChaCha20Poly1305::new(key.into());
    let nonce = Nonce::from_slice(nonce_bytes);
    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| DomainError::Internal("Decryption failed.".to_string()))
}

pub fn generate_totp_secret() -> String {
    let mut raw = [0u8; 20];
    OsRng.fill_bytes(&mut raw);
    BASE32_NOPAD.encode(&raw)
}

pub fn totp_otpauth_uri(issuer: &str, email: &str, secret_base32: &str) -> String {
    let enc_issuer = urlencoding_minimal(issuer);
    let enc_email = urlencoding_minimal(email);
    format!(
        "otpauth://totp/{enc_issuer}:{enc_email}?secret={secret_base32}&issuer={enc_issuer}&algorithm=SHA1&digits=6&period=30"
    )
}

fn urlencoding_minimal(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push('%');
            out.push_str(&format!("{b:02X}"));
        }
    }
    out
}

/// Computes RFC 6238 6-digit TOTP code for a given 30-second time step.
pub fn totp_code_at(secret_base32: &str, time_step: u64) -> DomainResult<u32> {
    let secret = BASE32_NOPAD
        .decode(secret_base32.trim().to_ascii_uppercase().as_bytes())
        .map_err(|_| DomainError::Validation("Invalid TOTP secret encoding.".to_string()))?;
    let mut mac = <HmacSha1 as Mac>::new_from_slice(&secret)
        .map_err(|_| DomainError::Internal("Invalid TOTP HMAC key.".to_string()))?;
    mac.update(&time_step.to_be_bytes());
    let digest = mac.finalize().into_bytes();
    let offset = (digest[19] & 0x0f) as usize;
    let bin = ((digest[offset] as u32 & 0x7f) << 24)
        | ((digest[offset + 1] as u32) << 16)
        | ((digest[offset + 2] as u32) << 8)
        | (digest[offset + 3] as u32);
    Ok(bin % 1_000_000)
}

/// Verifies a 6-digit TOTP code within ±1 window and enforces replay protection against `last_used_step`.
pub fn verify_totp_code(
    secret_base32: &str,
    code: &str,
    unix_seconds: u64,
    last_used_step: Option<i64>,
) -> Option<i64> {
    let cleaned = code.trim();
    if cleaned.len() != 6 || !cleaned.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let current_step = (unix_seconds / 30) as i64;
    for delta in [-1i64, 0i64, 1i64] {
        let step = current_step + delta;
        if step < 0 {
            continue;
        }
        if last_used_step.is_some_and(|used| step <= used) {
            continue;
        }
        if let Ok(expected) = totp_code_at(secret_base32, step as u64) {
            let expected_str = format!("{expected:06}");
            if expected_str.as_bytes().ct_eq(cleaned.as_bytes()).into() {
                return Some(step);
            }
        }
    }
    None
}

pub fn generate_recovery_codes(count: usize) -> Vec<String> {
    (0..count)
        .map(|_| {
            let mut b = [0u8; 5];
            OsRng.fill_bytes(&mut b);
            let hex = hex::encode(b).to_ascii_uppercase();
            format!("{}-{}", &hex[0..5], &hex[5..10])
        })
        .collect()
}

pub fn generate_reference_code(prefix: &str) -> String {
    let mut b = [0u8; 6];
    OsRng.fill_bytes(&mut b);
    format!("{prefix}-{}", hex::encode(b).to_ascii_uppercase())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argon2id_roundtrip() {
        let hash = hash_password("StrongPassphrase!2026", 4096, 1, 1).unwrap();
        assert!(verify_password("StrongPassphrase!2026", &hash));
        assert!(!verify_password("WrongPassphrase!2026", &hash));
    }

    #[test]
    fn totp_and_replay_protection() {
        let secret = generate_totp_secret();
        let now = 1_760_000_000u64;
        let step = (now / 30) as i64;
        let code = format!("{:06}", totp_code_at(&secret, step as u64).unwrap());
        assert_eq!(verify_totp_code(&secret, &code, now, None), Some(step));
        // Replaying the same step MUST fail.
        assert_eq!(verify_totp_code(&secret, &code, now, Some(step)), None);
    }

    #[test]
    fn secret_encryption_roundtrip() {
        let mut key = [0u8; 32];
        OsRng.fill_bytes(&mut key);
        let (ct, nonce) = encrypt_secret(&key, b"JBSWY3DPEHPK3PXP").unwrap();
        let pt = decrypt_secret(&key, &ct, &nonce).unwrap();
        assert_eq!(pt, b"JBSWY3DPEHPK3PXP");
    }

    #[test]
    fn razorpay_signature_verification() {
        let raw = br#"{"event":"payment.captured","payload":{}}"#;
        let sig = hmac_sha256_hex(b"whsec_test_123456", raw).unwrap();
        assert!(verify_razorpay_signature("whsec_test_123456", raw, &sig));
        assert!(!verify_razorpay_signature(
            "whsec_test_123456",
            br#"{"event":"tampered"}"#,
            &sig
        ));
        assert!(!verify_razorpay_signature("wrong_secret", raw, &sig));
    }
}
