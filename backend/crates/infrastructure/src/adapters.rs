use std::path::{Component, Path, PathBuf};

use fightfor_application::{
    CreatePaymentOrderRequest, CreatePaymentOrderResult, EmailMessage, EmailProvider,
    ObjectStorage, PaymentProvider, StoredObject, generate_reference_code, ports::BoxFuture,
    sha256_hex, verify_razorpay_signature,
};
use fightfor_domain::{DomainError, DomainResult, validation::validate_storage_key};

// ============================================================================
// RAZORPAY PAYMENT ADAPTER (Sandbox enabled locally; Live disabled by default)
// ============================================================================

#[derive(Debug, Clone)]
pub struct RazorpayAdapter {
    mode: String,
    key_id: Option<String>,
    key_secret: Option<String>,
    webhook_secret: String,
    live_enabled: bool,
}

impl RazorpayAdapter {
    pub fn new(
        mode: String,
        key_id: Option<String>,
        key_secret: Option<String>,
        webhook_secret: String,
        live_enabled: bool,
    ) -> Self {
        Self {
            mode,
            key_id,
            key_secret,
            webhook_secret,
            live_enabled,
        }
    }
}

impl PaymentProvider for RazorpayAdapter {
    fn provider_name(&self) -> &'static str {
        "razorpay"
    }

    fn mode(&self) -> &'static str {
        if self.live_enabled && self.mode.eq_ignore_ascii_case("live") {
            "live"
        } else {
            "sandbox"
        }
    }

    fn create_order<'a>(
        &'a self,
        req: CreatePaymentOrderRequest,
    ) -> BoxFuture<'a, DomainResult<CreatePaymentOrderResult>> {
        Box::pin(async move {
            if self.mode() == "live" {
                let _key = self.key_id.as_deref().ok_or_else(|| {
                    DomainError::ComplianceBlocked("Razorpay live key_id missing.".to_string())
                })?;
                let _secret = self.key_secret.as_deref().ok_or_else(|| {
                    DomainError::ComplianceBlocked("Razorpay live key_secret missing.".to_string())
                })?;
                return Err(DomainError::ComplianceBlocked(
                    "Live Razorpay order creation requires completed legal onboarding, live-http TLS client compilation, and active merchant credentials.".to_string(),
                ));
            }

            // Sandbox order ID mirrors Razorpay format cleanly while never claiming live settlement.
            let suffix = &sha256_hex(req.idempotency_key.as_bytes())[..14];
            Ok(CreatePaymentOrderResult {
                provider: "razorpay".to_string(),
                mode: "sandbox".to_string(),
                provider_order_id: format!("order_sbx_{suffix}"),
                checkout_key_id: self
                    .key_id
                    .clone()
                    .unwrap_or_else(|| "rzp_test_SANDBOX_DISABLED".to_string()),
            })
        })
    }

    fn verify_webhook_signature(&self, raw_body: &[u8], signature: &str) -> bool {
        verify_razorpay_signature(&self.webhook_secret, raw_body, signature)
    }
}

// ============================================================================
// EMAIL ADAPTER (Log/Outbox-safe when external Resend API key is unavailable)
// ============================================================================

#[derive(Debug, Clone)]
pub struct LogEmailProvider {
    from: String,
}

impl LogEmailProvider {
    pub fn new(from: String) -> Self {
        Self { from }
    }
}

impl EmailProvider for LogEmailProvider {
    fn send<'a>(&'a self, msg: EmailMessage) -> BoxFuture<'a, DomainResult<String>> {
        Box::pin(async move {
            // Never log sensitive tokens, reset links, or PII in production logs.
            let msg_id = generate_reference_code("LOGMAIL");
            tracing::info!(
                email_from = %self.from,
                subject = %fightfor_domain::validation::sanitize_for_log(&msg.subject),
                idempotency_key = %fightfor_domain::validation::sanitize_for_log(&msg.idempotency_key),
                msg_id = %msg_id,
                "Email recorded via local log adapter (configure RESEND_API_KEY + TLS for external delivery)"
            );
            Ok(msg_id)
        })
    }
}

// ============================================================================
// OBJECT STORAGE ADAPTER (Local public/private split + path traversal guard)
// ============================================================================

#[derive(Debug, Clone)]
pub struct LocalObjectStorage {
    public_root: PathBuf,
    private_root: PathBuf,
}

impl LocalObjectStorage {
    pub fn new(public_root: impl Into<PathBuf>, private_root: impl Into<PathBuf>) -> Self {
        Self {
            public_root: public_root.into(),
            private_root: private_root.into(),
        }
    }

    fn safe_join(root: &Path, key: &str) -> DomainResult<PathBuf> {
        validate_storage_key(key)?;
        let mut target = root.to_path_buf();
        for comp in Path::new(key).components() {
            match comp {
                Component::Normal(part) => target.push(part),
                _ => {
                    return Err(DomainError::Validation(
                        "Invalid path component in storage key.".to_string(),
                    ));
                }
            }
        }
        Ok(target)
    }

    /// Strips JPEG APP1 (EXIF/GPS/XMP) and APP13 metadata segments so public photos never leak location.
    pub fn strip_jpeg_exif(bytes: &[u8]) -> Vec<u8> {
        if bytes.len() < 4 || bytes[0] != 0xFF || bytes[1] != 0xD8 {
            return bytes.to_vec();
        }
        let mut out = Vec::with_capacity(bytes.len());
        out.extend_from_slice(&bytes[0..2]); // SOI
        let mut i = 2usize;
        while i + 3 < bytes.len() {
            if bytes[i] != 0xFF {
                out.extend_from_slice(&bytes[i..]);
                break;
            }
            let marker = bytes[i + 1];
            // SOS (Start of Scan): copy remainder verbatim
            if marker == 0xDA || marker == 0xD9 {
                out.extend_from_slice(&bytes[i..]);
                break;
            }
            // Standalone markers
            if marker == 0x00 || (0xD0..=0xD7).contains(&marker) || marker == 0x01 {
                out.extend_from_slice(&bytes[i..i + 2]);
                i += 2;
                continue;
            }
            let seg_len = u16::from_be_bytes([bytes[i + 2], bytes[i + 3]]) as usize;
            if seg_len < 2 || i + 2 + seg_len > bytes.len() {
                out.extend_from_slice(&bytes[i..]);
                break;
            }
            // Drop APP1 (0xE1: EXIF/XMP/GPS), APP2 (ICC/MPF), APP13 (IPTC), COM (0xFE)
            if matches!(marker, 0xE1 | 0xED | 0xFE) {
                i += 2 + seg_len;
                continue;
            }
            out.extend_from_slice(&bytes[i..i + 2 + seg_len]);
            i += 2 + seg_len;
        }
        out
    }

    async fn write_file(path: &Path, data: &[u8]) -> DomainResult<()> {
        if let Some(parent) = path.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| DomainError::Internal(format!("Storage mkdir failed: {e}")))?;
        }
        tokio::fs::write(path, data)
            .await
            .map_err(|e| DomainError::Internal(format!("Storage write failed: {e}")))
    }
}

impl ObjectStorage for LocalObjectStorage {
    fn store_public<'a>(
        &'a self,
        key: &'a str,
        bytes: &'a [u8],
        mime_type: &'a str,
    ) -> BoxFuture<'a, DomainResult<StoredObject>> {
        Box::pin(async move {
            let cleaned = if mime_type == "image/jpeg" {
                Self::strip_jpeg_exif(bytes)
            } else {
                bytes.to_vec()
            };
            let dest = Self::safe_join(&self.public_root, key)?;
            Self::write_file(&dest, &cleaned).await?;
            Ok(StoredObject {
                key: key.to_string(),
                size_bytes: cleaned.len(),
                sha256_hex: sha256_hex(&cleaned),
                mime_type: mime_type.to_string(),
                public_path: Some(format!("/api/v1/media/public/{key}")),
            })
        })
    }

    fn store_private<'a>(
        &'a self,
        key: &'a str,
        bytes: &'a [u8],
        mime_type: &'a str,
    ) -> BoxFuture<'a, DomainResult<StoredObject>> {
        Box::pin(async move {
            let dest = Self::safe_join(&self.private_root, key)?;
            Self::write_file(&dest, bytes).await?;
            Ok(StoredObject {
                key: key.to_string(),
                size_bytes: bytes.len(),
                sha256_hex: sha256_hex(bytes),
                mime_type: mime_type.to_string(),
                public_path: None,
            })
        })
    }

    fn read_private<'a>(&'a self, key: &'a str) -> BoxFuture<'a, DomainResult<Vec<u8>>> {
        Box::pin(async move {
            let target = Self::safe_join(&self.private_root, key)?;
            tokio::fs::read(&target)
                .await
                .map_err(|_| DomainError::NotFound)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_jpeg_exif_app1_segment() {
        let mut jpg = vec![0xFF, 0xD8];
        // APP1 segment: FF E1 len(6) "Exif"
        jpg.extend_from_slice(&[0xFF, 0xE1, 0x00, 0x06, b'E', b'x', b'i', b'f']);
        // SOS marker + image data
        jpg.extend_from_slice(&[0xFF, 0xDA, 0x00, 0x02, 0x11, 0x22, 0xFF, 0xD9]);
        let stripped = LocalObjectStorage::strip_jpeg_exif(&jpg);
        assert!(!stripped.windows(4).any(|w| w == b"Exif"));
        assert!(stripped.starts_with(&[0xFF, 0xD8]));
        assert!(stripped.ends_with(&[0xFF, 0xD9]));
    }
}
