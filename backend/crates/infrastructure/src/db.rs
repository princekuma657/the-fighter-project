use sqlx::{PgPool, Postgres, Transaction, postgres::PgPoolOptions};
use std::time::Duration;
use uuid::Uuid;

pub async fn connect_pool(database_url: &str, max_connections: u32) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(max_connections)
        .min_connections(1)
        .acquire_timeout(Duration::from_secs(10))
        .idle_timeout(Duration::from_secs(300))
        .connect(database_url)
        .await
}

pub async fn run_migrations(pool: &PgPool) -> Result<(), sqlx::migrate::MigrateError> {
    sqlx::migrate!("../../migrations").run(pool).await
}

/// Sets transaction-local PostgreSQL RLS context variables safely.
/// Always cleared automatically on COMMIT / ROLLBACK (`is_local = true`).
pub async fn set_rls_context(
    tx: &mut Transaction<'_, Postgres>,
    current_user_id: Option<Uuid>,
    is_staff_context: bool,
    guest_donation_id: Option<Uuid>,
) -> Result<(), sqlx::Error> {
    let uid = current_user_id.map(|u| u.to_string()).unwrap_or_default();
    let staff = if is_staff_context { "true" } else { "false" };
    let guest = guest_donation_id.map(|g| g.to_string()).unwrap_or_default();

    sqlx::query("SELECT set_config('app.current_user_id', $1, true), set_config('app.is_staff_context', $2, true), set_config('app.guest_donation_id', $3, true)")
        .bind(uid)
        .bind(staff)
        .bind(guest)
        .execute(&mut **tx)
        .await?;
    Ok(())
}
