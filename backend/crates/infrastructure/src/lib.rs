#![forbid(unsafe_code)]

pub mod adapters;
pub mod audit;
pub mod config_loader;
pub mod db;
pub mod ledger_service;
pub mod payment_service;
pub mod rate_limiter;

pub use adapters::{LocalObjectStorage, LogEmailProvider, RazorpayAdapter};
pub use audit::{record_audit_log, record_security_event};
pub use config_loader::load_config;
pub use db::{connect_pool, run_migrations, set_rls_context};
pub use ledger_service::{LedgerPostingMeta, post_balanced_transaction};
pub use payment_service::{
    CheckoutInput, CheckoutOutput, WebhookOutcome, create_checkout_order,
    expire_stale_reservations, process_razorpay_webhook,
};
pub use rate_limiter::InMemoryRateLimiter;
