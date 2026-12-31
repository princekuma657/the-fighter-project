#![forbid(unsafe_code)]

pub mod config;
pub mod crypto;
pub mod ports;

pub use config::AppConfig;
pub use crypto::{
    constant_time_eq_hex, decrypt_secret, encrypt_secret, generate_opaque_token,
    generate_recovery_codes, generate_reference_code, generate_totp_secret, hash_password,
    hash_token_sha256, hmac_sha256_hex, sha256_hex, totp_code_at, totp_otpauth_uri,
    verify_password, verify_razorpay_signature, verify_totp_code,
};
pub use ports::{
    CreatePaymentOrderRequest, CreatePaymentOrderResult, EmailMessage, EmailProvider,
    ObjectStorage, PaymentProvider, StoredObject,
};
