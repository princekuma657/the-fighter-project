use sqlx::{Postgres, Transaction};
use uuid::Uuid;

pub async fn record_audit_log(
    tx: &mut Transaction<'_, Postgres>,
    actor_id: Option<Uuid>,
    actor_role: Option<&str>,
    action: &str,
    resource_type: &str,
    resource_id: Option<&str>,
    request_id: Option<&str>,
    result: &str,
    ip_address: Option<&str>,
    metadata_redacted: serde_json::Value,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        r#"
        INSERT INTO audit_logs
            (actor_id, actor_role, action, resource_type, resource_id, request_id, result, ip_address, metadata_redacted)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        "#,
    )
    .bind(actor_id)
    .bind(actor_role)
    .bind(action)
    .bind(resource_type)
    .bind(resource_id)
    .bind(request_id)
    .bind(result)
    .bind(ip_address)
    .bind(metadata_redacted)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn record_security_event(
    pool: &sqlx::PgPool,
    severity: &str,
    event_type: &str,
    user_id: Option<Uuid>,
    ip_address: Option<&str>,
    request_id: Option<&str>,
    details_redacted: serde_json::Value,
) {
    let _ = sqlx::query(
        r#"
        INSERT INTO security_events
            (severity, event_type, user_id, ip_address, request_id, details_redacted)
        VALUES ($1, $2, $3, $4, $5, $6)
        "#,
    )
    .bind(severity)
    .bind(event_type)
    .bind(user_id)
    .bind(ip_address)
    .bind(request_id)
    .bind(details_redacted)
    .execute(pool)
    .await;
}
