use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use fightfor_application::{
    AppConfig, CreatePaymentOrderRequest, PaymentProvider, generate_opaque_token,
    generate_reference_code, hash_token_sha256, sha256_hex,
};
use fightfor_domain::{
    BalancedTransaction, CampaignState, Currency, DomainError, DomainResult, Paise,
    TransitionContext, validation::normalize_and_validate_email,
};

use crate::audit::{record_audit_log, record_security_event};
use crate::db::set_rls_context;
use crate::ledger_service::{LedgerPostingMeta, post_balanced_transaction};

#[derive(Debug, Clone)]
pub struct CheckoutInput {
    pub campaign_id: Uuid,
    pub donor_user_id: Option<Uuid>,
    pub donor_name: String,
    pub donor_email: String,
    pub donor_country: String,
    pub currency: String,
    pub amount_paise: i64,
    pub is_anonymous_public: bool,
    pub terms_accepted: bool,
    pub privacy_accepted: bool,
    pub idempotency_key: String,
    pub note_to_team: Option<String>,
    pub request_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckoutOutput {
    pub donation_id: Uuid,
    pub reference_code: String,
    pub provider_order_id: String,
    pub checkout_key_id: String,
    pub mode: String,
    pub amount_paise: i64,
    pub currency: String,
    pub status: String,
    pub expires_at: chrono::DateTime<Utc>,
    /// Returned strictly once for guest checkout so the browser can exchange it into an HttpOnly cookie.
    pub guest_exchange_token: Option<String>,
}

/// Creates a donation, funding reservation (under SELECT ... FOR UPDATE row lock), and provider order.
/// Guarantees concurrent checkouts can NEVER reserve beyond the remaining campaign goal.
pub async fn create_checkout_order(
    pool: &PgPool,
    cfg: &AppConfig,
    provider: &dyn PaymentProvider,
    input: CheckoutInput,
) -> DomainResult<CheckoutOutput> {
    let currency = Currency::parse_launch_currency(&input.currency)?;
    if !input.donor_country.eq_ignore_ascii_case("IN") {
        return Err(DomainError::ComplianceBlocked(
            "International donations remain disabled until legal authorization is complete."
                .to_string(),
        ));
    }
    if !input.terms_accepted || !input.privacy_accepted {
        return Err(DomainError::Validation(
            "You must accept the donation policy and privacy terms to continue.".to_string(),
        ));
    }
    let email_norm = normalize_and_validate_email(&input.donor_email)?;
    let donor_name = input.donor_name.trim().to_string();
    if donor_name.is_empty() || donor_name.chars().count() > 160 {
        return Err(DomainError::Validation(
            "Please enter a valid donor name.".to_string(),
        ));
    }
    let amount = Paise::from_positive(input.amount_paise)?;
    if amount.as_i64() < cfg.min_donation_paise || amount.as_i64() > cfg.max_donation_paise {
        return Err(DomainError::Validation(format!(
            "Donation amount must be between {} and {}.",
            Paise::from_non_negative(cfg.min_donation_paise)?.format_inr(),
            Paise::from_non_negative(cfg.max_donation_paise)?.format_inr()
        )));
    }
    if input.idempotency_key.trim().len() < 8 || input.idempotency_key.len() > 128 {
        return Err(DomainError::Validation(
            "Invalid idempotency key.".to_string(),
        ));
    }

    let mut tx = pool
        .begin()
        .await
        .map_err(|e| DomainError::Internal(format!("DB begin failed: {e}")))?;
    set_rls_context(&mut tx, input.donor_user_id, true, None)
        .await
        .map_err(|e| DomainError::Internal(format!("RLS context failed: {e}")))?;

    // Check idempotent replay first.
    if let Some((donation_id, ref_code, status, existing_amount, po_order_id, po_mode, res_exp)) =
        sqlx::query_as::<
            _,
            (
                Uuid,
                String,
                String,
                i64,
                String,
                String,
                chrono::DateTime<Utc>,
            ),
        >(
            r#"
            SELECT d.id, d.reference_code, d.status, d.amount_paise,
                   COALESCE(po.provider_order_id, ''), COALESCE(po.mode, 'sandbox'),
                   COALESCE(fr.expires_at, d.created_at)
            FROM donations d
            LEFT JOIN payment_orders po ON po.donation_id = d.id
            LEFT JOIN funding_reservations fr ON fr.donation_id = d.id
            WHERE d.idempotency_key = $1
            "#,
        )
        .bind(&input.idempotency_key)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Idempotency lookup failed: {e}")))?
    {
        tx.commit().await.ok();
        return Ok(CheckoutOutput {
            donation_id,
            reference_code: ref_code,
            provider_order_id: po_order_id,
            checkout_key_id: cfg
                .razorpay_key_id
                .clone()
                .unwrap_or_else(|| "rzp_test_SANDBOX_DISABLED".to_string()),
            mode: po_mode,
            amount_paise: existing_amount,
            currency: "INR".to_string(),
            status,
            expires_at: res_exp,
            guest_exchange_token: None,
        });
    }

    // Lock campaign row to serialize concurrent balance reservations strictly.
    let campaign_row = sqlx::query_as::<_, (Uuid, String, i64, i64, i64, String)>(
        r#"
        SELECT c.id, c.state, c.goal_paise, c.verified_raised_paise, c.active_reserved_paise, f.status
        FROM campaigns c
        JOIN fighters f ON f.id = c.fighter_id
        WHERE c.id = $1
        FOR UPDATE OF c
        "#,
    )
    .bind(input.campaign_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Campaign lock failed: {e}")))?;

    let Some((campaign_id, state_str, goal_i64, raised_i64, reserved_i64, fighter_status)) =
        campaign_row
    else {
        return Err(DomainError::NotFound);
    };

    let state: CampaignState = state_str.parse()?;
    if fighter_status != "published" || !state.accepts_donations() {
        return Err(DomainError::Conflict(
            "This campaign is not currently accepting donations.".to_string(),
        ));
    }

    let goal = Paise::from_positive(goal_i64)?;
    let raised = Paise::from_non_negative(raised_i64)?;
    let reserved = Paise::from_non_negative(reserved_i64)?;
    let remaining = Paise::remaining_toward(goal, raised, reserved)?;
    if amount > remaining {
        return Err(DomainError::OverfundingPrevented);
    }

    let ref_code = generate_reference_code("DON");
    let is_guest = input.donor_user_id.is_none();
    let now = Utc::now();
    let expires_at = now + Duration::minutes(cfg.reservation_ttl_minutes);

    let (donation_id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO donations
            (reference_code, campaign_id, donor_user_id, is_guest, donor_name, donor_email,
             donor_email_normalized, donor_country, is_anonymous_public, amount_paise,
             currency, status, terms_accepted_at, terms_version, privacy_accepted_at,
             idempotency_key, note_to_team)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'IN', $8, $9, 'INR', 'pending', $10, '1.0', $10, $11, $12)
        RETURNING id
        "#,
    )
    .bind(&ref_code)
    .bind(campaign_id)
    .bind(input.donor_user_id)
    .bind(is_guest)
    .bind(&donor_name)
    .bind(input.donor_email.trim())
    .bind(&email_norm)
    .bind(input.is_anonymous_public)
    .bind(amount.as_i64())
    .bind(now)
    .bind(&input.idempotency_key)
    .bind(input.note_to_team.as_deref().map(|s| s.trim().chars().take(500).collect::<String>()))
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Donation insert failed: {e}")))?;

    // Reserve capacity atomically while row lock is held.
    sqlx::query(
        "INSERT INTO funding_reservations (campaign_id, donation_id, amount_paise, status, expires_at) VALUES ($1, $2, $3, 'active', $4)",
    )
    .bind(campaign_id)
    .bind(donation_id)
    .bind(amount.as_i64())
    .bind(expires_at)
    .execute(&mut *tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Reservation insert failed: {e}")))?;

    let new_reserved = reserved.checked_add(amount)?;
    sqlx::query("UPDATE campaigns SET active_reserved_paise = $1 WHERE id = $2")
        .bind(new_reserved.as_i64())
        .bind(campaign_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Campaign reserve update failed: {e}")))?;

    // Call provider adapter.
    let order = provider
        .create_order(CreatePaymentOrderRequest {
            donation_id,
            reference_code: ref_code.clone(),
            amount,
            currency,
            idempotency_key: input.idempotency_key.clone(),
        })
        .await?;

    sqlx::query(
        r#"
        INSERT INTO payment_orders
            (donation_id, provider, mode, idempotency_key, provider_order_id, amount_paise, currency, status)
        VALUES ($1, $2, $3, $4, $5, $6, 'INR', 'created')
        "#,
    )
    .bind(donation_id)
    .bind(&order.provider)
    .bind(&order.mode)
    .bind(&input.idempotency_key)
    .bind(&order.provider_order_id)
    .bind(amount.as_i64())
    .execute(&mut *tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Payment order insert failed: {e}")))?;

    let guest_exchange_token = if is_guest {
        let raw = generate_opaque_token();
        let hash = hash_token_sha256(&raw);
        sqlx::query(
            r#"
            INSERT INTO guest_access_credentials (donation_id, token_hash, kind, expires_at)
            VALUES ($1, $2, 'exchange_token', $3)
            "#,
        )
        .bind(donation_id)
        .bind(&hash[..])
        .bind(now + Duration::hours(24))
        .execute(&mut *tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Guest credential insert failed: {e}")))?;
        Some(raw)
    } else {
        None
    };

    // Enqueue pending payment notification in outbox.
    sqlx::query(
        r#"
        INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key)
        VALUES ('email.donation_pending', 'donation', $1, $2, $3)
        ON CONFLICT (idempotency_key) DO NOTHING
        "#,
    )
    .bind(donation_id)
    .bind(serde_json::json!({
        "to": email_norm,
        "reference_code": ref_code,
        "amount_paise": amount.as_i64(),
    }))
    .bind(format!("email.donation_pending:{donation_id}"))
    .execute(&mut *tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Outbox enqueue failed: {e}")))?;

    record_audit_log(
        &mut tx,
        input.donor_user_id,
        if is_guest { Some("GUEST") } else { Some("DONOR") },
        "donation.checkout_created",
        "donation",
        Some(&donation_id.to_string()),
        input.request_id.as_deref(),
        "success",
        None,
        serde_json::json!({ "campaign_id": campaign_id, "amount_paise": amount.as_i64(), "mode": order.mode }),
    )
    .await
    .map_err(|e| DomainError::Internal(format!("Audit log failed: {e}")))?;

    tx.commit()
        .await
        .map_err(|e| DomainError::Internal(format!("Checkout commit failed: {e}")))?;

    Ok(CheckoutOutput {
        donation_id,
        reference_code: ref_code,
        provider_order_id: order.provider_order_id,
        checkout_key_id: order.checkout_key_id,
        mode: order.mode,
        amount_paise: amount.as_i64(),
        currency: "INR".to_string(),
        status: "pending".to_string(),
        expires_at,
        guest_exchange_token,
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WebhookOutcome {
    Processed,
    IgnoredDuplicate,
    ReconciliationRequired(String),
}

/// Verifies raw-body HMAC signature and processes Razorpay webhooks idempotently inside a DB transaction.
/// A frontend success callback alone can NEVER mark a donation as paid.
pub async fn process_razorpay_webhook(
    pool: &PgPool,
    provider: &dyn PaymentProvider,
    raw_body: &[u8],
    signature_header: &str,
    event_id_header: Option<&str>,
    request_id: Option<&str>,
) -> DomainResult<WebhookOutcome> {
    if !provider.verify_webhook_signature(raw_body, signature_header) {
        record_security_event(
            pool,
            "high",
            "webhook.invalid_signature",
            None,
            None,
            request_id,
            serde_json::json!({ "provider": "razorpay" }),
        )
        .await;
        return Err(DomainError::Unauthorized);
    }

    let payload: serde_json::Value = serde_json::from_slice(raw_body)
        .map_err(|_| DomainError::Validation("Malformed webhook JSON payload.".to_string()))?;
    let event_type = payload
        .get("event")
        .and_then(|v| v.as_str())
        .ok_or_else(|| DomainError::Validation("Missing webhook event type.".to_string()))?;
    let payload_hash = sha256_hex(raw_body);
    let provider_event_id = event_id_header
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("sha256_{}", &payload_hash[..32]));

    let mut tx = pool
        .begin()
        .await
        .map_err(|e| DomainError::Internal(format!("Webhook tx begin failed: {e}")))?;
    set_rls_context(&mut tx, None, true, None)
        .await
        .map_err(|e| DomainError::Internal(format!("RLS context failed: {e}")))?;

    // Deduplicate webhook delivery atomically.
    let inserted = sqlx::query_as::<_, (Uuid,)>(
        r#"
        INSERT INTO payment_webhooks
            (provider, provider_event_id, event_type, signature_valid, payload_sha256, payload_redacted, processing_status)
        VALUES ('razorpay', $1, $2, TRUE, $3, $4, 'received')
        ON CONFLICT (provider, provider_event_id) DO NOTHING
        RETURNING id
        "#,
    )
    .bind(&provider_event_id)
    .bind(event_type)
    .bind(&payload_hash)
    .bind(serde_json::json!({ "event": event_type, "event_id": provider_event_id }))
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Webhook dedup insert failed: {e}")))?;

    let Some((webhook_row_id,)) = inserted else {
        tx.commit().await.ok();
        return Ok(WebhookOutcome::IgnoredDuplicate);
    };

    let outcome = match event_type {
        "payment.captured" => {
            handle_payment_captured(&mut tx, &payload, provider.mode(), request_id).await?
        }
        "payment.failed" => handle_payment_failed(&mut tx, &payload).await?,
        "payment.dispute.created" => handle_payment_disputed(&mut tx, &payload).await?,
        _ => WebhookOutcome::Processed,
    };

    let (status_label, err_note) = match &outcome {
        WebhookOutcome::Processed => ("processed", None),
        WebhookOutcome::IgnoredDuplicate => ("ignored_duplicate", None),
        WebhookOutcome::ReconciliationRequired(msg) => {
            ("reconciliation_required", Some(msg.as_str()))
        }
    };

    sqlx::query("UPDATE payment_webhooks SET processing_status = $1, error_summary = $2, processed_at = now() WHERE id = $3")
        .bind(status_label)
        .bind(err_note)
        .bind(webhook_row_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Webhook finalize failed: {e}")))?;

    tx.commit()
        .await
        .map_err(|e| DomainError::Internal(format!("Webhook commit failed: {e}")))?;

    Ok(outcome)
}

async fn handle_payment_captured(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    payload: &serde_json::Value,
    mode: &str,
    request_id: Option<&str>,
) -> DomainResult<WebhookOutcome> {
    let entity = payload
        .pointer("/payload/payment/entity")
        .ok_or_else(|| DomainError::Validation("Missing payment entity.".to_string()))?;
    let order_id = entity
        .get("order_id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| DomainError::Validation("Missing order_id.".to_string()))?;
    let payment_id = entity
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| DomainError::Validation("Missing payment id.".to_string()))?;
    let amount_i64 = entity
        .get("amount")
        .and_then(|v| v.as_i64())
        .ok_or_else(|| DomainError::Validation("Missing payment amount.".to_string()))?;
    let fee_i64 = entity
        .get("fee")
        .and_then(|v| v.as_i64())
        .unwrap_or(0)
        .max(0);
    let tax_i64 = entity
        .get("tax")
        .and_then(|v| v.as_i64())
        .unwrap_or(0)
        .max(0);
    let currency = entity
        .get("currency")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let method = entity
        .get("method")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");

    if !currency.eq_ignore_ascii_case("INR") {
        return Ok(WebhookOutcome::ReconciliationRequired(
            "Non-INR currency mismatch".to_string(),
        ));
    }

    let order_row = sqlx::query_as::<_, (Uuid, Uuid, i64, String)>(
        "SELECT id, donation_id, amount_paise, status FROM payment_orders WHERE provider_order_id = $1 FOR UPDATE",
    )
    .bind(order_id)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Payment order lookup failed: {e}")))?;

    let Some((po_id, donation_id, expected_amount, po_status)) = order_row else {
        return Ok(WebhookOutcome::ReconciliationRequired(
            "Unknown provider_order_id".to_string(),
        ));
    };

    if po_status == "paid" {
        return Ok(WebhookOutcome::IgnoredDuplicate);
    }

    if amount_i64 != expected_amount {
        sqlx::query("UPDATE donations SET status = 'reconciliation_required' WHERE id = $1")
            .bind(donation_id)
            .execute(&mut **tx)
            .await
            .ok();
        sqlx::query(
            "INSERT INTO reconciliation_records (scope, reference_type, reference_id, expected_paise, actual_paise, discrepancy_paise, status, notes) VALUES ('payment', 'donation', $1, $2, $3, $4, 'open', 'Captured amount mismatch')",
        )
        .bind(donation_id)
        .bind(expected_amount)
        .bind(amount_i64)
        .bind(amount_i64.saturating_sub(expected_amount))
        .execute(&mut **tx)
        .await
        .ok();
        return Ok(WebhookOutcome::ReconciliationRequired(
            "Captured amount mismatch".to_string(),
        ));
    }

    // Lock donation + campaign.
    let (campaign_id, ref_code, donor_email_norm, donor_name): (Uuid, String, String, String) =
        sqlx::query_as(
            "SELECT campaign_id, reference_code, donor_email_normalized, donor_name FROM donations WHERE id = $1 FOR UPDATE",
        )
        .bind(donation_id)
        .fetch_one(&mut **tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Donation lock failed: {e}")))?;

    let (state_str, goal_i64, raised_i64, reserved_i64): (String, i64, i64, i64) =
        sqlx::query_as(
            "SELECT state, goal_paise, verified_raised_paise, active_reserved_paise FROM campaigns WHERE id = $1 FOR UPDATE",
        )
        .bind(campaign_id)
        .fetch_one(&mut **tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Campaign lock failed: {e}")))?;

    // Check reservation status (handle late capture after expiry without overfunding!).
    let res_status: Option<String> = sqlx::query_scalar(
        "SELECT status FROM funding_reservations WHERE donation_id = $1 FOR UPDATE",
    )
    .bind(donation_id)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Reservation lookup failed: {e}")))?;

    let total_fee = Paise::from_non_negative(fee_i64.saturating_add(tax_i64))?;
    let gross = Paise::from_positive(amount_i64)?;
    if total_fee > gross {
        return Ok(WebhookOutcome::ReconciliationRequired(
            "Fee exceeds gross payment".to_string(),
        ));
    }

    // Insert payment transaction (idempotent on provider_payment_id).
    sqlx::query(
        r#"
        INSERT INTO payment_transactions
            (donation_id, payment_order_id, provider, mode, provider_payment_id, amount_paise, fee_paise, tax_on_fee_paise, currency, method_category, status, captured_at)
        VALUES ($1, $2, 'razorpay', $3, $4, $5, $6, $7, 'INR', $8, 'captured', now())
        ON CONFLICT (provider_payment_id) DO NOTHING
        "#,
    )
    .bind(donation_id)
    .bind(po_id)
    .bind(mode)
    .bind(payment_id)
    .bind(amount_i64)
    .bind(fee_i64)
    .bind(tax_i64)
    .bind(method)
    .execute(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Payment tx insert failed: {e}")))?;

    let was_active = res_status.as_deref() == Some("active");
    let new_reserved = if was_active {
        reserved_i64.saturating_sub(amount_i64)
    } else {
        reserved_i64
    };

    // Guard against late-capture overfunding beyond goal.
    let new_raised = raised_i64.saturating_add(amount_i64);
    if !was_active && new_raised > goal_i64 {
        sqlx::query("UPDATE donations SET status = 'reconciliation_required', actual_fee_paise = $2 WHERE id = $1")
            .bind(donation_id)
            .bind(total_fee.as_i64())
            .execute(&mut **tx)
            .await
            .ok();
        sqlx::query("UPDATE payment_orders SET status = 'paid' WHERE id = $1")
            .bind(po_id)
            .execute(&mut **tx)
            .await
            .ok();
        sqlx::query(
            "INSERT INTO reconciliation_records (scope, reference_type, reference_id, expected_paise, actual_paise, discrepancy_paise, status, notes) VALUES ('campaign_balance', 'donation', $1, $2, $3, $4, 'open', 'Late capture after reservation expiry would exceed campaign goal — refund review required')",
        )
        .bind(donation_id)
        .bind(goal_i64.saturating_sub(raised_i64))
        .bind(amount_i64)
        .bind(new_raised.saturating_sub(goal_i64))
        .execute(&mut **tx)
        .await
        .ok();
        // Still post to ledger so cash received is accurately tracked!
        let balanced = BalancedTransaction::donation_captured(
            campaign_id,
            gross,
            total_fee,
            &format!("Late capture pending refund review {ref_code}"),
        )?;
        post_balanced_transaction(
            tx,
            LedgerPostingMeta {
                idempotency_key: &format!("donation_captured:{payment_id}"),
                tx_type: "donation_captured",
                description: &format!(
                    "Late captured donation {ref_code} (reconciliation required)"
                ),
                reference_type: "donation",
                reference_id: Some(donation_id),
                campaign_id: Some(campaign_id),
                reverses_tx_id: None,
                posted_by: None,
            },
            &balanced,
        )
        .await?;
        return Ok(WebhookOutcome::ReconciliationRequired(
            "Late capture would exceed goal; queued for refund review".to_string(),
        ));
    }

    // Normal capture path: update reservation, payment order, donation, campaign, ledger, receipt, outbox.
    sqlx::query("UPDATE funding_reservations SET status = 'converted', resolved_at = now() WHERE donation_id = $1 AND status = 'active'")
        .bind(donation_id)
        .execute(&mut **tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Reservation convert failed: {e}")))?;

    sqlx::query("UPDATE payment_orders SET status = 'paid' WHERE id = $1")
        .bind(po_id)
        .execute(&mut **tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Payment order update failed: {e}")))?;

    sqlx::query("UPDATE donations SET status = 'succeeded', actual_fee_paise = $2 WHERE id = $1")
        .bind(donation_id)
        .bind(total_fee.as_i64())
        .execute(&mut **tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Donation update failed: {e}")))?;

    let balanced = BalancedTransaction::donation_captured(
        campaign_id,
        gross,
        total_fee,
        &format!("Verified donation {ref_code}"),
    )?;
    post_balanced_transaction(
        tx,
        LedgerPostingMeta {
            idempotency_key: &format!("donation_captured:{payment_id}"),
            tx_type: "donation_captured",
            description: &format!("Verified donation {ref_code} ({mode})"),
            reference_type: "donation",
            reference_id: Some(donation_id),
            campaign_id: Some(campaign_id),
            reverses_tx_id: None,
            posted_by: None,
        },
        &balanced,
    )
    .await?;

    // Advance campaign state cleanly using domain transition rules.
    let current_state: CampaignState = state_str.parse()?;
    let target_state = if new_raised >= goal_i64 {
        CampaignState::Funded
    } else if current_state == CampaignState::Published {
        CampaignState::Funding
    } else {
        current_state
    };

    if target_state != current_state {
        let ctx = TransitionContext {
            fighter_is_published_and_verified: true,
            verified_raised: Paise::from_non_negative(new_raised)?,
            goal: Paise::from_positive(goal_i64)?,
            triggered_by_verified_payment: true,
            ..Default::default()
        };
        if current_state == CampaignState::Published && target_state == CampaignState::Funded {
            // Two-step transition log: PUBLISHED -> FUNDING -> FUNDED
            sqlx::query(
                "INSERT INTO campaign_state_events (campaign_id, from_state, to_state, reason, evidence_ref, request_id) VALUES ($1, 'PUBLISHED', 'FUNDING', 'First verified donation received', $2, $3)",
            )
            .bind(campaign_id)
            .bind(payment_id)
            .bind(request_id)
            .execute(&mut **tx)
            .await
            .ok();
            sqlx::query(
                "INSERT INTO campaign_state_events (campaign_id, from_state, to_state, reason, evidence_ref, request_id) VALUES ($1, 'FUNDING', 'FUNDED', 'Verified donations reached campaign goal', $2, $3)",
            )
            .bind(campaign_id)
            .bind(payment_id)
            .bind(request_id)
            .execute(&mut **tx)
            .await
            .ok();
        } else if current_state
            .validate_transition(target_state, &ctx)
            .is_ok()
        {
            sqlx::query(
                "INSERT INTO campaign_state_events (campaign_id, from_state, to_state, reason, evidence_ref, request_id) VALUES ($1, $2, $3, 'Verified payment capture', $4, $5)",
            )
            .bind(campaign_id)
            .bind(current_state.as_str())
            .bind(target_state.as_str())
            .bind(payment_id)
            .bind(request_id)
            .execute(&mut **tx)
            .await
            .ok();
        }
    }

    sqlx::query(
        r#"
        UPDATE campaigns
        SET verified_raised_paise = $1,
            active_reserved_paise = $2,
            state = $3,
            funded_at = CASE WHEN $3 = 'FUNDED' AND funded_at IS NULL THEN now() ELSE funded_at END
        WHERE id = $4
        "#,
    )
    .bind(new_raised)
    .bind(new_reserved)
    .bind(target_state.as_str())
    .bind(campaign_id)
    .execute(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Campaign update failed: {e}")))?;

    // Issue non-tax acknowledgment receipt (tax receipts remain disabled until legal onboarding!).
    let receipt_num = generate_reference_code("RCP");
    sqlx::query(
        r#"
        INSERT INTO receipts (receipt_number, donation_id, amount_paise, currency, is_tax_receipt, receipt_type, snapshot)
        VALUES ($1, $2, $3, 'INR', FALSE, 'acknowledgment', $4)
        ON CONFLICT (donation_id) DO NOTHING
        "#,
    )
    .bind(&receipt_num)
    .bind(donation_id)
    .bind(amount_i64)
    .bind(serde_json::json!({
        "receipt_number": receipt_num,
        "donation_reference": ref_code,
        "donor_name": donor_name,
        "amount_paise": amount_i64,
        "fee_paise": total_fee.as_i64(),
        "currency": "INR",
        "mode": mode,
        "tax_deductible": false,
        "note": "Ordinary donation acknowledgment. Not a tax-exemption certificate.",
    }))
    .execute(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Receipt issue failed: {e}")))?;

    // Outbox notification for confirmation & receipt delivery.
    sqlx::query(
        r#"
        INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key)
        VALUES ('email.donation_confirmed', 'donation', $1, $2, $3)
        ON CONFLICT (idempotency_key) DO NOTHING
        "#,
    )
    .bind(donation_id)
    .bind(serde_json::json!({
        "to": donor_email_norm,
        "reference_code": ref_code,
        "receipt_number": receipt_num,
        "amount_paise": amount_i64,
    }))
    .bind(format!("email.donation_confirmed:{donation_id}"))
    .execute(&mut **tx)
    .await
    .ok();

    record_audit_log(
        tx,
        None,
        Some("WEBHOOK"),
        "payment.captured",
        "donation",
        Some(&donation_id.to_string()),
        request_id,
        "success",
        None,
        serde_json::json!({ "campaign_id": campaign_id, "amount_paise": amount_i64, "mode": mode }),
    )
    .await
    .ok();

    Ok(WebhookOutcome::Processed)
}

async fn handle_payment_failed(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    payload: &serde_json::Value,
) -> DomainResult<WebhookOutcome> {
    let Some(order_id) = payload
        .pointer("/payload/payment/entity/order_id")
        .and_then(|v| v.as_str())
    else {
        return Ok(WebhookOutcome::Processed);
    };

    if let Some((po_id, donation_id)) = sqlx::query_as::<_, (Uuid, Uuid)>(
        "SELECT id, donation_id FROM payment_orders WHERE provider_order_id = $1 FOR UPDATE",
    )
    .bind(order_id)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Payment order lookup failed: {e}")))?
    {
        sqlx::query(
            "UPDATE payment_orders SET status = 'failed' WHERE id = $1 AND status NOT IN ('paid')",
        )
        .bind(po_id)
        .execute(&mut **tx)
        .await
        .ok();
        sqlx::query("UPDATE donations SET status = 'failed' WHERE id = $1 AND status IN ('initiated', 'pending')")
            .bind(donation_id)
            .execute(&mut **tx)
            .await
            .ok();
        if let Some((campaign_id, res_amount)) = sqlx::query_as::<_, (Uuid, i64)>(
            "UPDATE funding_reservations SET status = 'released', resolved_at = now() WHERE donation_id = $1 AND status = 'active' RETURNING campaign_id, amount_paise",
        )
        .bind(donation_id)
        .fetch_optional(&mut **tx)
        .await
        .ok()
        .flatten()
        {
            sqlx::query("UPDATE campaigns SET active_reserved_paise = GREATEST(0, active_reserved_paise - $1) WHERE id = $2")
                .bind(res_amount)
                .bind(campaign_id)
                .execute(&mut **tx)
                .await
                .ok();
        }
    }
    Ok(WebhookOutcome::Processed)
}

async fn handle_payment_disputed(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    payload: &serde_json::Value,
) -> DomainResult<WebhookOutcome> {
    if let Some(payment_id) = payload
        .pointer("/payload/payment/entity/id")
        .and_then(|v| v.as_str())
    {
        if let Some((donation_id, amount_paise)) = sqlx::query_as::<_, (Uuid, i64)>(
            "SELECT donation_id, amount_paise FROM payment_transactions WHERE provider_payment_id = $1",
        )
        .bind(payment_id)
        .fetch_optional(&mut **tx)
        .await
        .ok()
        .flatten()
        {
            sqlx::query("UPDATE donations SET status = 'disputed' WHERE id = $1")
                .bind(donation_id)
                .execute(&mut **tx)
                .await
                .ok();
            sqlx::query("UPDATE payment_transactions SET status = 'disputed' WHERE provider_payment_id = $1")
                .bind(payment_id)
                .execute(&mut **tx)
                .await
                .ok();
            sqlx::query(
                "INSERT INTO reconciliation_records (scope, reference_type, reference_id, expected_paise, actual_paise, discrepancy_paise, status, notes) VALUES ('payment', 'donation', $1, $2, 0, $2, 'escalated', 'Payment dispute created by provider')",
            )
            .bind(donation_id)
            .bind(amount_paise)
            .execute(&mut **tx)
            .await
            .ok();
            return Ok(WebhookOutcome::ReconciliationRequired("Payment dispute opened".to_string()));
        }
    }
    Ok(WebhookOutcome::Processed)
}

/// Expires stale active funding reservations safely and releases campaign capacity.
pub async fn expire_stale_reservations(pool: &PgPool) -> Result<u64, sqlx::Error> {
    let mut tx = pool.begin().await?;
    set_rls_context(&mut tx, None, true, None).await?;
    let rows: Vec<(Uuid, Uuid, i64)> = sqlx::query_as(
        r#"
        UPDATE funding_reservations
        SET status = 'expired', resolved_at = now()
        WHERE id IN (
            SELECT id FROM funding_reservations
            WHERE status = 'active' AND expires_at < now()
            LIMIT 100
            FOR UPDATE SKIP LOCKED
        )
        RETURNING donation_id, campaign_id, amount_paise
        "#,
    )
    .fetch_all(&mut *tx)
    .await?;

    let count = rows.len() as u64;
    for (donation_id, campaign_id, amount_paise) in rows {
        sqlx::query("UPDATE campaigns SET active_reserved_paise = GREATEST(0, active_reserved_paise - $1) WHERE id = $2")
            .bind(amount_paise)
            .bind(campaign_id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("UPDATE donations SET status = 'expired' WHERE id = $1 AND status IN ('initiated', 'pending')")
            .bind(donation_id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("UPDATE payment_orders SET status = 'expired' WHERE donation_id = $1 AND status IN ('creating', 'created')")
            .bind(donation_id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(count)
}
