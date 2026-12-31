use serde::{Deserialize, Serialize};

/// Centrally configurable platform runtime configuration.
/// Secrets are loaded strictly from environment variables.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub env: String,
    pub brand_name: String,
    pub brand_tagline: String,
    pub support_email: String,
    pub site_url: String,
    pub server_host: String,
    pub server_port: u16,
    pub allowed_origins: Vec<String>,
    pub cookie_secure: bool,
    pub request_timeout_seconds: u64,
    pub max_request_body_bytes: usize,
    pub max_upload_bytes: usize,
    pub database_url: String,
    pub redis_url: Option<String>,
    pub internal_bff_secret: Option<String>,
    pub session_ttl_hours: i64,
    pub admin_session_ttl_hours: i64,
    pub reauth_window_minutes: i64,
    pub argon2_memory_kib: u32,
    pub argon2_iterations: u32,
    pub argon2_parallelism: u32,
    pub mfa_encryption_key: [u8; 32],
    pub razorpay_key_id: Option<String>,
    pub razorpay_key_secret: Option<String>,
    pub razorpay_webhook_secret: String,
    pub payments_mode: String,
    pub live_payments_enabled: bool,
    pub reservation_ttl_minutes: i64,
    pub min_donation_paise: i64,
    pub max_donation_paise: i64,
    pub ads_global_enabled: bool,
    pub ads_global_kill_switch: bool,
    pub storage_public_dir: String,
    pub storage_private_dir: String,
    pub email_provider: String,
    pub email_from: String,
    pub resend_api_key: Option<String>,
    pub rate_limit_auth_per_minute: u32,
    pub rate_limit_api_per_minute: u32,
    pub rate_limit_checkout_per_minute: u32,
    pub rate_limit_guest_lookup_per_minute: u32,
    pub trust_proxy_headers: bool,
}

impl AppConfig {
    pub fn is_production(&self) -> bool {
        self.env.eq_ignore_ascii_case("production")
    }

    pub fn is_sandbox(&self) -> bool {
        self.payments_mode.eq_ignore_ascii_case("sandbox") && !self.live_payments_enabled
    }

    /// Validates security-critical launch invariants before serving traffic.
    pub fn validate(&self) -> Result<(), String> {
        if self.brand_name.trim().is_empty() {
            return Err("BRAND_NAME cannot be empty.".to_string());
        }
        if self.database_url.trim().is_empty() {
            return Err("DATABASE_URL must be configured.".to_string());
        }
        if self.is_production() {
            if !self.cookie_secure {
                return Err("COOKIE_SECURE must be true in production.".to_string());
            }
            if self.razorpay_webhook_secret.len() < 24 {
                return Err(
                    "RAZORPAY_WEBHOOK_SECRET must be at least 24 characters in production."
                        .to_string(),
                );
            }
            if self.internal_bff_secret.as_deref().unwrap_or("").len() < 24 {
                return Err(
                    "INTERNAL_BFF_SECRET must be at least 24 characters in production.".to_string(),
                );
            }
        }
        if self.live_payments_enabled {
            if self.payments_mode != "live" {
                return Err("LIVE_PAYMENTS_ENABLED=true requires PAYMENTS_MODE=live.".to_string());
            }
            if self.razorpay_key_id.as_deref().unwrap_or("").is_empty()
                || self.razorpay_key_secret.as_deref().unwrap_or("").is_empty()
            {
                return Err(
                    "Razorpay live credentials are required when LIVE_PAYMENTS_ENABLED=true."
                        .to_string(),
                );
            }
        }
        Ok(())
    }
}
