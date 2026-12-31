use std::sync::Arc;

use fightfor_application::{AppConfig, EmailProvider, ObjectStorage, PaymentProvider};
use fightfor_infrastructure::InMemoryRateLimiter;
use sqlx::PgPool;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub config: Arc<AppConfig>,
    pub payment_provider: Arc<dyn PaymentProvider>,
    pub email_provider: Arc<dyn EmailProvider>,
    pub storage: Arc<dyn ObjectStorage>,
    pub rate_limiter: InMemoryRateLimiter,
    /// Pre-computed Argon2id hash used during failed email lookups to prevent timing-based enumeration.
    pub dummy_password_hash: Arc<String>,
}
