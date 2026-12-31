use axum::{
    Json,
    body::Bytes,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, header},
    response::IntoResponse,
};
use chrono::{Duration, Utc};
use serde::Deserialize;
use uuid::Uuid;

use fightfor_application::{generate_opaque_token, hash_token_sha256, hmac_sha256_hex};
use fightfor_domain::{DomainError, validation::normalize_and_validate_email};
use fightfor_infrastructure::{
    CheckoutInput, WebhookOutcome, create_checkout_order, process_razorpay_webhook, set_rls_context,
};

use crate::{
    error::ApiResult,
    security::{
        GUEST_COOKIE_NAME, build_cookie, check_rate_limit, client_ip_key, load_session_principal,
        request_id_from_headers, require_guest_donation_id,
    },
    state::AppState,
};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CheckoutRequest {
    pub campaign_id: Uuid,
    pub donor_name: String,
    pub donor_email: String,
    pub donor_country: String,
    pub currency: String,
    pub amount_paise: i64,
    pub is_anonymous_public: Option<bool>,
    pub terms_accepted: bool,
    pub privacy_accepted: bool,
    pub idempotency_key: String,
    pub note_to_team: Option<String>,
}

/// Guest OR registered donor checkout endpoint.
/// Never accepts payment status, price, fee, or campaign balance from the client.
pub async fn checkout(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CheckoutRequest>,
) -> ApiResult<impl IntoResponse> {
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    check_rate_limit(
        &state,
        &format!("checkout:{ip}"),
        state.config.rate_limit_checkout_per_minute,
    )?;

    let principal = load_session_principal(&state, &headers).await?;
    let donor_user_id = principal.map(|p| p.user_id);

    let output = create_checkout_order(
        &state.pool,
        &state.config,
        state.payment_provider.as_ref(),
        CheckoutInput {
            campaign_id: req.campaign_id,
            donor_user_id,
            donor_name: req.donor_name,
            donor_email: req.donor_email,
            donor_country: req.donor_country,
            currency: req.currency,
            amount_paise: req.amount_paise,
            is_anonymous_public: req.is_anonymous_public.unwrap_or(true),
            terms_accepted: req.terms_accepted,
            privacy_accepted: req.privacy_accepted,
            idempotency_key: req.idempotency_key,
            note_to_team: req.note_to_team,
            request_id: request_id_from_headers(&headers),
        },
    )
    .await?;

    Ok((StatusCode::CREATED, Json(output)))
}

/// SANDBOX ONLY endpoint that constructs a properly signed synthetic Razorpay webhook
/// and submits it through the exact same signature-verification & idempotent processing path.
/// Returns 404/403 whenever live mode is enabled.
pub async fn sandbox_confirm(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(donation_id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    if !state.config.is_sandbox() {
        return Err(DomainError::NotFound.into());
    }
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    check_rate_limit(
        &state,
        &format!("checkout:sandbox:{ip}"),
        state.config.rate_limit_checkout_per_minute,
    )?;

    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, None, true, None).await?;
    let row = sqlx::query_as::<_, (String, i64, String)>(
        r#"
        SELECT po.provider_order_id, po.amount_paise, po.mode
        FROM payment_orders po
        WHERE po.donation_id = $1
        "#,
    )
    .bind(donation_id)
    .fetch_optional(&mut *tx)
    .await?;
    tx.commit().await?;

    let Some((provider_order_id, amount_paise, mode)) = row else {
        return Err(DomainError::NotFound.into());
    };
    if mode != "sandbox" {
        return Err(DomainError::Forbidden.into());
    }

    let fee_paise = amount_paise / 50; // 2% simulated gateway fee (for sandbox testing only)
    let event_payload = serde_json::json!({
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": format!("pay_sbx_{}", donation_id.simple()),
                    "order_id": provider_order_id,
                    "amount": amount_paise,
                    "fee": fee_paise,
                    "tax": 0,
                    "currency": "INR",
                    "method": "sandbox_upi",
                    "status": "captured"
                }
            }
        }
    });
    let raw = serde_json::to_vec(&event_payload)
        .map_err(|_| DomainError::Internal("JSON serialize failed".to_string()))?;
    let sig = hmac_sha256_hex(state.config.razorpay_webhook_secret.as_bytes(), &raw)?;
    let event_id = format!("evt_sbx_{}", donation_id.simple());

    let outcome = process_razorpay_webhook(
        &state.pool,
        state.payment_provider.as_ref(),
        &raw,
        &sig,
        Some(&event_id),
        request_id_from_headers(&headers).as_deref(),
    )
    .await?;

    let status_text = match outcome {
        WebhookOutcome::Processed => "processed",
        WebhookOutcome::IgnoredDuplicate => "ignored_duplicate",
        WebhookOutcome::ReconciliationRequired(_) => "reconciliation_required",
    };

    Ok(Json(serde_json::json!({
        "mode": "sandbox",
        "outcome": status_text,
        "donation_id": donation_id,
        "note": "Sandbox simulated capture verified via HMAC-SHA256 webhook pipeline. No real funds were moved."
    })))
}

/// Dedicated raw-body Razorpay webhook ingress.
pub async fn razorpay_webhook(
    State(state): State<AppState>,
    headers: HeaderMap,
    raw_body: Bytes,
) -> ApiResult<Json<serde_json::Value>> {
    let signature = headers
        .get("x-razorpay-signature")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let event_id = headers
        .get("x-razorpay-event-id")
        .and_then(|v| v.to_str().ok());

    let outcome = process_razorpay_webhook(
        &state.pool,
        state.payment_provider.as_ref(),
        &raw_body,
        signature,
        event_id,
        request_id_from_headers(&headers).as_deref(),
    )
    .await?;

    let status_str = match outcome {
        WebhookOutcome::Processed => "processed",
        WebhookOutcome::IgnoredDuplicate => "ignored_duplicate",
        WebhookOutcome::ReconciliationRequired(msg) => {
            return Ok(Json(serde_json::json!({
                "status": "reconciliation_required",
                "note": msg,
            })));
        }
    };

    Ok(Json(serde_json::json!({ "status": status_str })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GuestExchangeRequest {
    pub token: String,
}

/// One-time token exchange that converts a high-entropy guest tracking credential
/// into an HttpOnly cookie bound strictly to a single donation.
pub async fn guest_exchange(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<GuestExchangeRequest>,
) -> ApiResult<impl IntoResponse> {
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    check_rate_limit(
        &state,
        &format!("guest:exchange:{ip}"),
        state.config.rate_limit_guest_lookup_per_minute,
    )?;

    let hash = hash_token_sha256(req.token.trim());
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, None, true, None).await?;

    let row = sqlx::query_as::<_, (Uuid, Uuid)>(
        r#"
        SELECT id, donation_id FROM guest_access_credentials
        WHERE token_hash = $1
          AND kind IN ('exchange_token', 'recovery_token')
          AND consumed_at IS NULL
          AND revoked_at IS NULL
          AND expires_at > now()
        FOR UPDATE
        "#,
    )
    .bind(&hash[..])
    .fetch_optional(&mut *tx)
    .await?;

    let Some((cred_id, donation_id)) = row else {
        return Err(DomainError::Unauthorized.into());
    };

    sqlx::query("UPDATE guest_access_credentials SET consumed_at = now() WHERE id = $1")
        .bind(cred_id)
        .execute(&mut *tx)
        .await?;

    let sess_raw = generate_opaque_token();
    let sess_hash = hash_token_sha256(&sess_raw);
    sqlx::query(
        r#"
        INSERT INTO guest_access_credentials (donation_id, token_hash, kind, expires_at)
        VALUES ($1, $2, 'session_token', $3)
        "#,
    )
    .bind(donation_id)
    .bind(&sess_hash[..])
    .bind(Utc::now() + Duration::hours(2))
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    let mut resp = (
        StatusCode::OK,
        Json(serde_json::json!({ "status": "ok", "donation_id": donation_id })),
    )
        .into_response();
    resp.headers_mut().append(
        header::SET_COOKIE,
        build_cookie(
            GUEST_COOKIE_NAME,
            &sess_raw,
            7200,
            state.config.cookie_secure,
            "Lax",
        ),
    );
    Ok(resp)
}

/// Strictly scoped guest tracking endpoint. Only returns the single donation bound to ff_guest.
pub async fn guest_tracking(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    let donation_id = require_guest_donation_id(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    // Enforce RLS guest isolation!
    set_rls_context(&mut tx, None, false, Some(donation_id)).await?;

    let row = sqlx::query_as::<
        _,
        (
            Uuid,
            String,
            i64,
            String,
            String,
            chrono::DateTime<Utc>,
            String,
            String,
            String,
            String,
            i64,
            i64,
        ),
    >(
        r#"
        SELECT d.id, d.reference_code, d.amount_paise, d.currency, d.status, d.created_at,
               c.title, c.state, f.slug, f.display_name, c.goal_paise, c.verified_raised_paise
        FROM donations d
        JOIN campaigns c ON c.id = d.campaign_id
        JOIN fighters f ON f.id = c.fighter_id
        WHERE d.id = $1
        "#,
    )
    .bind(donation_id)
    .fetch_optional(&mut *tx)
    .await?;

    let Some((
        id,
        ref_code,
        amount_paise,
        currency,
        status,
        created_at,
        camp_title,
        camp_state,
        fighter_slug,
        fighter_name,
        goal_paise,
        raised_paise,
    )) = row
    else {
        return Err(DomainError::NotFound.into());
    };

    let receipt: Option<(String, bool, serde_json::Value)> = sqlx::query_as(
        "SELECT receipt_number, is_tax_receipt, snapshot FROM receipts WHERE donation_id = $1",
    )
    .bind(donation_id)
    .fetch_optional(&mut *tx)
    .await?;

    let updates: Vec<(String, String, Option<chrono::DateTime<Utc>>)> = sqlx::query_as(
        "SELECT cu.title, cu.body, cu.published_at FROM campaign_updates cu JOIN donations d ON d.campaign_id = cu.campaign_id WHERE d.id = $1 AND cu.is_public = TRUE ORDER BY cu.published_at DESC NULLS LAST",
    )
    .bind(donation_id)
    .fetch_all(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(Json(serde_json::json!({
        "donation": {
            "id": id,
            "reference_code": ref_code,
            "amount_paise": amount_paise,
            "currency": currency,
            "status": status,
            "created_at": created_at,
        },
        "campaign": {
            "title": camp_title,
            "state": camp_state,
            "goal_paise": goal_paise,
            "verified_raised_paise": raised_paise,
            "fighter_slug": fighter_slug,
            "fighter_name": fighter_name,
        },
        "receipt": receipt.map(|(num, is_tax, snap)| serde_json::json!({
            "receipt_number": num,
            "is_tax_receipt": is_tax,
            "snapshot": snap,
        })),
        "updates": updates.into_iter().map(|(t, b, p)| serde_json::json!({
            "title": t, "body": b, "published_at": p
        })).collect::<Vec<_>>(),
    })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GuestRecoverRequest {
    pub email: String,
    pub reference_code: String,
}

/// Anti-enumerating guest tracking recovery request.
pub async fn guest_recover(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<GuestRecoverRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    check_rate_limit(
        &state,
        &format!("guest:recover:{ip}"),
        state.config.rate_limit_guest_lookup_per_minute,
    )?;

    if let Ok(email_norm) = normalize_and_validate_email(&req.email) {
        let mut tx = state.pool.begin().await?;
        set_rls_context(&mut tx, None, true, None).await?;
        if let Some(donation_id) = sqlx::query_scalar::<_, Uuid>(
            "SELECT id FROM donations WHERE donor_email_normalized = $1 AND reference_code = $2 AND is_guest = TRUE",
        )
        .bind(&email_norm)
        .bind(req.reference_code.trim())
        .fetch_optional(&mut *tx)
        .await?
        {
            let raw = generate_opaque_token();
            let hash = hash_token_sha256(&raw);
            let _ = sqlx::query(
                "INSERT INTO guest_access_credentials (donation_id, token_hash, kind, expires_at) VALUES ($1, $2, 'recovery_token', $3)",
            )
            .bind(donation_id)
            .bind(&hash[..])
            .bind(Utc::now() + Duration::minutes(30))
            .execute(&mut *tx)
            .await;
            let _ = sqlx::query(
                "INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key) VALUES ('email.guest_recovery', 'donation', $1, $2, $3)",
            )
            .bind(donation_id)
            .bind(serde_json::json!({ "to": email_norm, "reference_code": req.reference_code.trim() }))
            .bind(format!("email.guest_recovery:{}:{}", donation_id, Utc::now().timestamp()))
            .execute(&mut *tx)
            .await;
        }
        tx.commit().await?;
    }

    Ok(Json(serde_json::json!({
        "status": "ok",
        "message": "If a matching guest donation exists, a recovery link has been queued."
    })))
}
