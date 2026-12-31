#![forbid(unsafe_code)]

use std::sync::Arc;
use std::time::Duration;

use chrono::Utc;
use fightfor_application::{EmailMessage, EmailProvider};
use fightfor_infrastructure::expire_stale_reservations;
use sqlx::PgPool;
use uuid::Uuid;

/// Processes pending transactional outbox events using SKIP LOCKED for safe concurrent workers.
pub async fn process_outbox_batch(
    pool: &PgPool,
    email_provider: &Arc<dyn EmailProvider>,
    batch_size: i64,
) -> Result<usize, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let rows: Vec<(Uuid, String, serde_json::Value, String, i32, i32)> = sqlx::query_as(
        r#"
        UPDATE outbox_events
        SET status = 'processing', locked_at = now(), attempts = attempts + 1
        WHERE id IN (
            SELECT id FROM outbox_events
            WHERE status = 'pending' AND next_attempt_at <= now()
            ORDER BY next_attempt_at ASC, created_at ASC
            LIMIT $1
            FOR UPDATE SKIP LOCKED
        )
        RETURNING id, event_type, payload, idempotency_key, attempts, max_attempts
        "#,
    )
    .bind(batch_size.clamp(1, 100))
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;

    let mut handled = 0usize;
    for (id, event_type, payload, idempotency_key, attempts, max_attempts) in rows {
        let result = dispatch_event(
            pool,
            email_provider,
            &event_type,
            &payload,
            &idempotency_key,
        )
        .await;
        match result {
            Ok(()) => {
                sqlx::query("UPDATE outbox_events SET status = 'done', processed_at = now(), last_error = NULL WHERE id = $1")
                    .bind(id)
                    .execute(pool)
                    .await?;
                handled += 1;
            }
            Err(err_msg) => {
                if attempts >= max_attempts {
                    sqlx::query("UPDATE outbox_events SET status = 'dead_letter', last_error = $2 WHERE id = $1")
                        .bind(id)
                        .bind(&err_msg)
                        .execute(pool)
                        .await?;
                } else {
                    let backoff_secs = (2i64.saturating_pow(attempts.min(10) as u32)).min(3600);
                    let next_at = Utc::now() + chrono::Duration::seconds(backoff_secs);
                    sqlx::query("UPDATE outbox_events SET status = 'pending', next_attempt_at = $2, last_error = $3 WHERE id = $1")
                        .bind(id)
                        .bind(next_at)
                        .bind(&err_msg)
                        .execute(pool)
                        .await?;
                }
            }
        }
    }

    Ok(handled)
}

async fn dispatch_event(
    pool: &PgPool,
    email_provider: &Arc<dyn EmailProvider>,
    event_type: &str,
    payload: &serde_json::Value,
    idempotency_key: &str,
) -> Result<(), String> {
    if event_type.starts_with("email.") {
        let to = payload
            .get("to")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "Missing recipient email".to_string())?;
        let subject = match event_type {
            "email.verify_email" => "The Fighter Project — Verify your email address",
            "email.password_reset" => "The Fighter Project — Reset your password",
            "email.donation_pending" => "The Fighter Project — Donation initiated",
            "email.donation_confirmed" => "The Fighter Project — Donation confirmed & receipt",
            "email.campaign_funded" => "The Fighter Project — Equipment goal reached",
            "email.equipment_purchased" => "The Fighter Project — Equipment purchased",
            "email.equipment_delivered" => "The Fighter Project — Equipment delivered",
            "email.refund_confirmed" => "The Fighter Project — Refund confirmation",
            "email.security_alert" => "The Fighter Project — Security alert",
            "email.guest_recovery" => "The Fighter Project — Private donation tracking link",
            _ => "The Fighter Project notification",
        };
        let body = format!(
            "Event: {event_type}\nReference: {}\nDo not share private tracking links.",
            payload
                .get("reference_code")
                .and_then(|v| v.as_str())
                .unwrap_or("-")
        );
        let msg_id = email_provider
            .send(EmailMessage {
                to: to.to_string(),
                subject: subject.to_string(),
                text_body: body,
                idempotency_key: idempotency_key.to_string(),
            })
            .await
            .map_err(|e| e.to_string())?;

        let _ = sqlx::query(
            r#"
            INSERT INTO notifications (recipient_email, channel, template_key, status, provider_msg_id, idempotency_key, sent_at)
            VALUES ($1, 'email', $2, 'sent', $3, $4, now())
            ON CONFLICT (idempotency_key) DO NOTHING
            "#,
        )
        .bind(to)
        .bind(event_type)
        .bind(msg_id)
        .bind(idempotency_key)
        .execute(pool)
        .await;
    }
    Ok(())
}

/// Runs the continuous background worker loop until shutdown signal triggers.
pub async fn run_worker_loop(pool: PgPool, email_provider: Arc<dyn EmailProvider>) {
    let mut outbox_tick = tokio::time::interval(Duration::from_millis(1500));
    let mut sweep_tick = tokio::time::interval(Duration::from_secs(30));

    loop {
        tokio::select! {
            _ = outbox_tick.tick() => {
                if let Err(e) = process_outbox_batch(&pool, &email_provider, 20).await {
                    tracing::error!(error = %e, "Outbox worker batch error");
                }
            }
            _ = sweep_tick.tick() => {
                match expire_stale_reservations(&pool).await {
                    Ok(n) if n > 0 => tracing::info!(expired = n, "Expired stale funding reservations"),
                    Ok(_) => {}
                    Err(e) => tracing::error!(error = %e, "Reservation sweep error"),
                }
            }
            _ = tokio::signal::ctrl_c() => {
                tracing::info!("Worker shutting down gracefully");
                break;
            }
        }
    }
}
