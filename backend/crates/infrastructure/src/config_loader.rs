use fightfor_application::AppConfig;
use sha2::{Digest, Sha256};

fn env_str(key: &str, default: &str) -> String {
    std::env::var(key)
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| default.to_string())
}

fn env_opt(key: &str) -> Option<String> {
    std::env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

fn env_bool(key: &str, default: bool) -> bool {
    match std::env::var(key)
        .ok()
        .map(|v| v.trim().to_ascii_lowercase())
        .as_deref()
    {
        Some("true" | "1" | "yes") => true,
        Some("false" | "0" | "no") => false,
        _ => default,
    }
}

fn env_parse<T: std::str::FromStr>(key: &str, default: T) -> T {
    std::env::var(key)
        .ok()
        .and_then(|v| v.trim().parse().ok())
        .unwrap_or(default)
}

/// Loads platform config from environment variables (with `.env` loaded if present).
/// Fails closed if production security invariants are violated.
pub fn load_config() -> Result<AppConfig, String> {
    let _ = dotenvy::dotenv();
    let env = env_str("APP_ENV", "development");
    let is_prod = env.eq_ignore_ascii_case("production");

    let mfa_encryption_key = match env_opt("MFA_ENCRYPTION_KEY_HEX") {
        Some(hex_key) => {
            let decoded = hex::decode(hex_key)
                .map_err(|_| "MFA_ENCRYPTION_KEY_HEX must be valid 64-char hex.".to_string())?;
            if decoded.len() != 32 {
                return Err("MFA_ENCRYPTION_KEY_HEX must decode to exactly 32 bytes.".to_string());
            }
            let mut arr = [0u8; 32];
            arr.copy_from_slice(&decoded);
            arr
        }
        None if is_prod => {
            return Err("MFA_ENCRYPTION_KEY_HEX is mandatory in production.".to_string());
        }
        None => {
            // Deterministic dev-only derived key so local restarts don't break local enrolled dev MFA.
            // Never permitted in production (rejected above).
            let seed = env_str("DEV_KEY_SEED", "fightfor-local-dev-only-not-for-production");
            let mut h = Sha256::new();
            h.update(seed.as_bytes());
            let out: [u8; 32] = h.finalize().into();
            out
        }
    };

    let allowed_origins = env_str(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    )
    .split(',')
    .map(|s| s.trim().to_string())
    .filter(|s| !s.is_empty())
    .collect();

    let webhook_secret = match env_opt("RAZORPAY_WEBHOOK_SECRET") {
        Some(s) => s,
        None if is_prod => {
            return Err("RAZORPAY_WEBHOOK_SECRET is required in production.".to_string());
        }
        None => "sandbox-local-webhook-secret-change-me".to_string(),
    };

    let cfg = AppConfig {
        env,
        brand_name: env_str("BRAND_NAME", "The Fighter Project"),
        brand_tagline: env_str("BRAND_TAGLINE", "Built for fighters. Powered by people."),
        support_email: env_str("SUPPORT_EMAIL", ""),
        site_url: env_str("SITE_URL", "http://localhost:3000"),
        server_host: env_str("SERVER_HOST", "0.0.0.0"),
        server_port: env_parse("SERVER_PORT", env_parse("PORT", 8080)),
        allowed_origins,
        cookie_secure: env_bool("COOKIE_SECURE", is_prod),
        request_timeout_seconds: env_parse("REQUEST_TIMEOUT_SECONDS", 30),
        max_request_body_bytes: env_parse("MAX_REQUEST_BODY_BYTES", 2 * 1024 * 1024),
        max_upload_bytes: env_parse("MAX_UPLOAD_BYTES", 10 * 1024 * 1024),
        database_url: env_str("DATABASE_URL", ""),
        redis_url: env_opt("REDIS_URL"),
        internal_bff_secret: env_opt("INTERNAL_BFF_SECRET"),
        session_ttl_hours: env_parse("SESSION_TTL_HOURS", 24),
        admin_session_ttl_hours: env_parse("ADMIN_SESSION_TTL_HOURS", 8),
        reauth_window_minutes: env_parse("REAUTH_WINDOW_MINUTES", 10),
        argon2_memory_kib: env_parse("ARGON2_MEMORY_KIB", 19_456),
        argon2_iterations: env_parse("ARGON2_ITERATIONS", 2),
        argon2_parallelism: env_parse("ARGON2_PARALLELISM", 1),
        mfa_encryption_key,
        razorpay_key_id: env_opt("RAZORPAY_KEY_ID"),
        razorpay_key_secret: env_opt("RAZORPAY_KEY_SECRET"),
        razorpay_webhook_secret: webhook_secret,
        payments_mode: env_str("PAYMENTS_MODE", "sandbox"),
        live_payments_enabled: env_bool("LIVE_PAYMENTS_ENABLED", false),
        reservation_ttl_minutes: env_parse("RESERVATION_TTL_MINUTES", 15),
        min_donation_paise: env_parse("MIN_DONATION_PAISE", 10_000),
        max_donation_paise: env_parse("MAX_DONATION_PAISE", 50_000_000),
        ads_global_enabled: env_bool("ADS_GLOBAL_ENABLED", false),
        ads_global_kill_switch: env_bool("ADS_GLOBAL_KILL_SWITCH", true),
        storage_public_dir: env_str("STORAGE_PUBLIC_DIR", "./data/media/public"),
        storage_private_dir: env_str("STORAGE_PRIVATE_DIR", "./data/media/private"),
        email_provider: env_str("EMAIL_PROVIDER", "log"),
        email_from: env_str("EMAIL_FROM", "no-reply@example.org"),
        resend_api_key: env_opt("RESEND_API_KEY"),
        rate_limit_auth_per_minute: env_parse("RATE_LIMIT_AUTH_PER_MINUTE", 10),
        rate_limit_api_per_minute: env_parse("RATE_LIMIT_API_PER_MINUTE", 120),
        rate_limit_checkout_per_minute: env_parse("RATE_LIMIT_CHECKOUT_PER_MINUTE", 20),
        rate_limit_guest_lookup_per_minute: env_parse("RATE_LIMIT_GUEST_LOOKUP_PER_MINUTE", 15),
        trust_proxy_headers: env_bool("TRUST_PROXY_HEADERS", false),
    };

    cfg.validate()?;
    Ok(cfg)
}
