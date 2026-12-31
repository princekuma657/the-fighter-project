use axum::{
    Json,
    extract::{Path, State},
    http::HeaderMap,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use uuid::Uuid;

use fightfor_domain::DomainError;
use fightfor_infrastructure::{record_audit_log, set_rls_context};

use crate::{
    error::ApiResult,
    security::{request_id_from_headers, require_auth},
    state::AppState,
};

/// Lists strictly the authenticated donor's own donations (object-level isolation + RLS).
pub async fn list_my_donations(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    let p = require_auth(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), false, None).await?;

    let rows: Vec<(
        Uuid,
        String,
        i64,
        String,
        String,
        DateTime<Utc>,
        String,
        String,
        String,
        String,
        i64,
        i64,
        Option<String>,
    )> = sqlx::query_as(
        r#"
        SELECT d.id, d.reference_code, d.amount_paise, d.currency, d.status, d.created_at,
               c.title, c.state, f.slug, f.display_name, c.goal_paise, c.verified_raised_paise,
               r.receipt_number
        FROM donations d
        JOIN campaigns c ON c.id = d.campaign_id
        JOIN fighters f ON f.id = c.fighter_id
        LEFT JOIN receipts r ON r.donation_id = d.id
        WHERE d.donor_user_id = $1
        ORDER BY d.created_at DESC
        "#,
    )
    .bind(p.user_id)
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;

    Ok(Json(
        rows.into_iter()
            .map(
                |(
                    id,
                    ref_code,
                    amt,
                    cur,
                    status,
                    created_at,
                    camp_title,
                    camp_state,
                    fslug,
                    fname,
                    goal,
                    raised,
                    rcp,
                )| {
                    serde_json::json!({
                        "id": id,
                        "reference_code": ref_code,
                        "amount_paise": amt,
                        "currency": cur,
                        "status": status,
                        "created_at": created_at,
                        "campaign_title": camp_title,
                        "campaign_state": camp_state,
                        "fighter_slug": fslug,
                        "fighter_name": fname,
                        "goal_paise": goal,
                        "verified_raised_paise": raised,
                        "receipt_number": rcp,
                    })
                },
            )
            .collect(),
    ))
}

/// Strictly IDOR-proof single donation fetch: requires `donor_user_id = principal.user_id`.
pub async fn get_my_donation(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_auth(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), false, None).await?;

    let row: Option<(
        Uuid,
        String,
        i64,
        String,
        String,
        DateTime<Utc>,
        Uuid,
        String,
        String,
    )> = sqlx::query_as(
        r#"
            SELECT d.id, d.reference_code, d.amount_paise, d.currency, d.status, d.created_at,
                   d.campaign_id, c.title, c.state
            FROM donations d
            JOIN campaigns c ON c.id = d.campaign_id
            WHERE d.id = $1 AND d.donor_user_id = $2
            "#,
    )
    .bind(id)
    .bind(p.user_id)
    .fetch_optional(&mut *tx)
    .await?;
    tx.commit().await?;

    let Some((did, ref_code, amt, cur, status, created_at, cid, ctitle, cstate)) = row else {
        // Consistent 404 prevents resource enumeration across donor accounts.
        return Err(DomainError::NotFound.into());
    };

    Ok(Json(serde_json::json!({
        "id": did,
        "reference_code": ref_code,
        "amount_paise": amt,
        "currency": cur,
        "status": status,
        "created_at": created_at,
        "campaign_id": cid,
        "campaign_title": ctitle,
        "campaign_state": cstate,
    })))
}

/// Strictly IDOR-proof receipt retrieval.
pub async fn get_my_receipt(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_auth(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), false, None).await?;

    let row: Option<(Uuid, String, i64, bool, String, DateTime<Utc>, serde_json::Value)> =
        sqlx::query_as(
            r#"
            SELECT r.id, r.receipt_number, r.amount_paise, r.is_tax_receipt, r.receipt_type, r.issued_at, r.snapshot
            FROM receipts r
            JOIN donations d ON d.id = r.donation_id
            WHERE (r.id = $1 OR r.donation_id = $1) AND d.donor_user_id = $2
            "#,
        )
        .bind(id)
        .bind(p.user_id)
        .fetch_optional(&mut *tx)
        .await?;
    tx.commit().await?;

    let Some((rid, rnum, amt, is_tax, rtype, issued_at, snap)) = row else {
        return Err(DomainError::NotFound.into());
    };

    Ok(Json(serde_json::json!({
        "id": rid,
        "receipt_number": rnum,
        "amount_paise": amt,
        "is_tax_receipt": is_tax,
        "receipt_type": rtype,
        "issued_at": issued_at,
        "snapshot": snap,
    })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateProfileRequest {
    pub full_name: String,
    pub phone: Option<String>,
}

/// Mass-assignment-safe profile update: strictly allows full_name and phone ONLY.
pub async fn update_my_profile(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<UpdateProfileRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_auth(&state, &headers).await?;
    let full_name = req.full_name.trim().to_string();
    if full_name.is_empty() || full_name.chars().count() > 160 {
        return Err(DomainError::Validation("Invalid full name.".to_string()).into());
    }
    let phone = req
        .phone
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    if let Some(ref ph) = phone {
        if ph.len() < 6
            || ph.len() > 24
            || !ph
                .bytes()
                .all(|b| b.is_ascii_digit() || matches!(b, b'+' | b'-' | b' '))
        {
            return Err(DomainError::Validation("Invalid phone number.".to_string()).into());
        }
    }

    sqlx::query("UPDATE users SET full_name = $1, phone = $2 WHERE id = $3")
        .bind(&full_name)
        .bind(&phone)
        .bind(p.user_id)
        .execute(&state.pool)
        .await?;

    Ok(Json(
        serde_json::json!({ "status": "updated", "full_name": full_name }),
    ))
}

pub async fn list_my_sessions(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    let p = require_auth(&state, &headers).await?;
    let rows: Vec<(Uuid, Option<String>, bool, DateTime<Utc>, DateTime<Utc>)> = sqlx::query_as(
        "SELECT id, ip_address, mfa_verified, last_seen_at, expires_at FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC",
    )
    .bind(p.user_id)
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(
        rows.into_iter()
            .map(|(id, ip, mfa, last_seen, exp)| {
                serde_json::json!({
                    "id": id,
                    "is_current": id == p.session_id,
                    "ip_address": ip,
                    "mfa_verified": mfa,
                    "last_seen_at": last_seen,
                    "expires_at": exp,
                })
            })
            .collect(),
    ))
}

pub async fn revoke_my_session(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(session_id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_auth(&state, &headers).await?;
    let res = sqlx::query("UPDATE sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2")
        .bind(session_id)
        .bind(p.user_id)
        .execute(&state.pool)
        .await?;
    if res.rows_affected() == 0 {
        return Err(DomainError::NotFound.into());
    }
    Ok(Json(serde_json::json!({ "revoked": true })))
}

pub async fn request_account_deletion(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_auth(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    sqlx::query("UPDATE users SET deletion_requested_at = now() WHERE id = $1")
        .bind(p.user_id)
        .execute(&mut *tx)
        .await?;
    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "donor.deletion_requested",
        "user",
        Some(&p.user_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "financial_records_retained": true }),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(serde_json::json!({
        "status": "deletion_requested",
        "note": "Personal profile deletion requested. Legally required financial ledger and receipt records are retained under our retention policy."
    })))
}
