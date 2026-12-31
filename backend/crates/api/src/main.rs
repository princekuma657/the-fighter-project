#![forbid(unsafe_code)]

use std::net::SocketAddr;
use std::sync::Arc;

use fightfor_api::{build_router, state::AppState};
use fightfor_application::hash_password;
use fightfor_domain::validation::{normalize_and_validate_email, validate_password};
use fightfor_infrastructure::{
    InMemoryRateLimiter, LocalObjectStorage, LogEmailProvider, RazorpayAdapter, connect_pool,
    load_config, run_migrations,
};
use tracing_subscriber::{EnvFilter, layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
        .with(tracing_subscriber::fmt::layer().json())
        .init();

    let mut args = std::env::args().skip(1);
    let cmd = args.next().unwrap_or_else(|| "serve".to_string());

    let cfg = load_config().map_err(|e| anyhow::anyhow!("Configuration error: {e}"))?;
    let pool = connect_pool(&cfg.database_url, 16).await?;

    match cmd.as_str() {
        "migrate" => {
            run_migrations(&pool).await?;
            tracing::info!("Migrations completed successfully");
        }
        "bootstrap-admin" => {
            if std::env::var("AUTO_RUN_MIGRATIONS")
                .is_ok_and(|v| v.eq_ignore_ascii_case("true") || v == "1")
            {
                run_migrations(&pool).await?;
            }
            let email = std::env::var("BOOTSTRAP_ADMIN_EMAIL")
                .map_err(|_| anyhow::anyhow!("Set BOOTSTRAP_ADMIN_EMAIL environment variable"))?;
            let full_name = std::env::var("BOOTSTRAP_ADMIN_NAME")
                .unwrap_or_else(|_| "Platform Super Administrator".to_string());
            let password = std::env::var("BOOTSTRAP_ADMIN_PASSWORD").map_err(|_| {
                anyhow::anyhow!("Set BOOTSTRAP_ADMIN_PASSWORD environment variable")
            })?;

            let email_norm = normalize_and_validate_email(&email)?;
            validate_password(&password)?;
            let pw_hash = hash_password(
                &password,
                cfg.argon2_memory_kib,
                cfg.argon2_iterations,
                cfg.argon2_parallelism,
            )?;

            let mut tx = pool.begin().await?;
            let (user_id,): (uuid::Uuid,) = sqlx::query_as(
                r#"
                INSERT INTO users (email, email_normalized, full_name, password_hash, email_verified_at, is_active, is_staff)
                VALUES ($1, $2, $3, $4, now(), TRUE, TRUE)
                ON CONFLICT (email_normalized) DO UPDATE SET is_staff = TRUE, is_active = TRUE
                RETURNING id
                "#,
            )
            .bind(email.trim())
            .bind(&email_norm)
            .bind(full_name.trim())
            .bind(&pw_hash)
            .fetch_one(&mut *tx)
            .await?;

            sqlx::query(
                "INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = 'SUPER_ADMIN' ON CONFLICT DO NOTHING",
            )
            .bind(user_id)
            .execute(&mut *tx)
            .await?;
            tx.commit().await?;
            tracing::info!(%user_id, "SUPER_ADMIN account bootstrapped (MFA enrollment required on first login)");
        }
        "worker" => {
            let email_provider: Arc<dyn fightfor_application::EmailProvider> =
                Arc::new(LogEmailProvider::new(cfg.email_from.clone()));
            tracing::info!("Starting background outbox & reservation worker");
            fightfor_worker::run_worker_loop(pool, email_provider).await;
        }
        "serve" => {
            if std::env::var("AUTO_RUN_MIGRATIONS")
                .is_ok_and(|v| v.eq_ignore_ascii_case("true") || v == "1")
            {
                run_migrations(&pool).await?;
            }
            let dummy_hash = hash_password(
                "timing-equalization-dummy-passphrase-never-matches",
                cfg.argon2_memory_kib,
                cfg.argon2_iterations,
                cfg.argon2_parallelism,
            )?;
            let payment_provider: Arc<dyn fightfor_application::PaymentProvider> =
                Arc::new(RazorpayAdapter::new(
                    cfg.payments_mode.clone(),
                    cfg.razorpay_key_id.clone(),
                    cfg.razorpay_key_secret.clone(),
                    cfg.razorpay_webhook_secret.clone(),
                    cfg.live_payments_enabled,
                ));
            let email_provider: Arc<dyn fightfor_application::EmailProvider> =
                Arc::new(LogEmailProvider::new(cfg.email_from.clone()));
            let storage: Arc<dyn fightfor_application::ObjectStorage> =
                Arc::new(LocalObjectStorage::new(
                    cfg.storage_public_dir.clone(),
                    cfg.storage_private_dir.clone(),
                ));

            let addr: SocketAddr = format!("{}:{}", cfg.server_host, cfg.server_port).parse()?;
            let state = AppState {
                pool,
                config: Arc::new(cfg),
                payment_provider,
                email_provider,
                storage,
                rate_limiter: InMemoryRateLimiter::new(),
                dummy_password_hash: Arc::new(dummy_hash),
            };
            let app = build_router(state);
            let listener = tokio::net::TcpListener::bind(addr).await?;
            tracing::info!(%addr, "The Fighter Project API server listening");
            axum::serve(listener, app)
                .with_graceful_shutdown(async {
                    let _ = tokio::signal::ctrl_c().await;
                    tracing::info!("Graceful shutdown initiated");
                })
                .await?;
        }
        other => anyhow::bail!(
            "Unknown subcommand '{other}'. Use: serve | migrate | bootstrap-admin | worker"
        ),
    }

    Ok(())
}
