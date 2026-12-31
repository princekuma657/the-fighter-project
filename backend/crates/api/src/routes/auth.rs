use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::IntoResponse,
};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use fightfor_application::{
    decrypt_secret, encrypt_secret, generate_opaque_token, generate_recovery_codes,
    generate_totp_secret, hash_password, hash_token_sha256, totp_otpauth_uri, verify_password,
    verify_totp_code,
};
use fightfor_domain::{
    DomainError,
    validation::{normalize_and_validate_email, validate_password},
};
use fightfor_infrastructure::{audit::record_security_event, record_audit_log, set_rls_context};

use crate::{
    error::ApiResult,
    security::{
        SESSION_COOKIE_NAME, build_cookie, check_rate_limit, clear_cookie, client_ip_key,
        request_id_from_headers, require_auth,
    },
    state::AppState,
};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub full_name: String,
}

#[derive(Debug, Serialize)]
pub struct AuthUserResponse {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub is_staff: bool,
    pub mfa_verified: bool,
    pub mfa_enrolled: bool,
    pub roles: Vec<String>,
}

/// Optional donor registration. NEVER accepts role or is_staff fields (`deny_unknown_fields`).
pub async fn register(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<RegisterRequest>,
) -> ApiResult<impl IntoResponse> {
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    check_rate_limit(
        &state,
        &format!("auth:register:{ip}"),
        state.config.rate_limit_auth_per_minute,
    )?;

    let email_norm = normalize_and_validate_email(&req.email)?;
    validate_password(&req.password)?;
    let full_name = req.full_name.trim().to_string();
    if full_name.is_empty() || full_name.chars().count() > 160 {
        return Err(DomainError::Validation("Please enter a valid full name.".to_string()).into());
    }

    let existing: Option<Uuid> =
        sqlx::query_scalar("SELECT id FROM users WHERE email_normalized = $1")
            .bind(&email_norm)
            .fetch_optional(&state.pool)
            .await?;

    // Prevent account enumeration: return safe 201 message even if already registered.
    if existing.is_some() {
        return Ok((
            StatusCode::CREATED,
            Json(serde_json::json!({
                "status": "registered",
                "message": "If this email is eligible, verification instructions have been queued."
            })),
        )
            .into_response());
    }

    let pw_hash = hash_password(
        &req.password,
        state.config.argon2_memory_kib,
        state.config.argon2_iterations,
        state.config.argon2_parallelism,
    )?;

    let mut tx = state.pool.begin().await?;
    let (user_id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO users (email, email_normalized, full_name, password_hash, is_active, is_staff)
        VALUES ($1, $2, $3, $4, TRUE, FALSE)
        RETURNING id
        "#,
    )
    .bind(req.email.trim())
    .bind(&email_norm)
    .bind(&full_name)
    .bind(&pw_hash)
    .fetch_one(&mut *tx)
    .await?;

    // Always assigns DONOR role exclusively.
    sqlx::query(
        "INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = 'DONOR'",
    )
    .bind(user_id)
    .execute(&mut *tx)
    .await?;

    let verify_raw = generate_opaque_token();
    let verify_hash = hash_token_sha256(&verify_raw);
    sqlx::query(
        "INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at) VALUES ($1, 'email_verify', $2, $3)",
    )
    .bind(user_id)
    .bind(&verify_hash[..])
    .bind(Utc::now() + Duration::hours(24))
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key) VALUES ('email.verify_email', 'user', $1, $2, $3)",
    )
    .bind(user_id)
    .bind(serde_json::json!({ "to": email_norm, "reference_code": "VERIFY" }))
    .bind(format!("email.verify_email:{user_id}"))
    .execute(&mut *tx)
    .await?;

    record_audit_log(
        &mut tx,
        Some(user_id),
        Some("DONOR"),
        "auth.donor_registered",
        "user",
        Some(&user_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({}),
    )
    .await?;

    tx.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({
            "status": "registered",
            "message": "If this email is eligible, verification instructions have been queued."
        })),
    )
        .into_response())
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<LoginRequest>,
) -> ApiResult<impl IntoResponse> {
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    let req_id = request_id_from_headers(&headers);
    check_rate_limit(
        &state,
        &format!("auth:login:{ip}"),
        state.config.rate_limit_auth_per_minute,
    )?;

    let email_norm = normalize_and_validate_email(&req.email).unwrap_or_default();
    let user_row = sqlx::query_as::<
        _,
        (Uuid, String, String, String, bool, bool, i32, Option<chrono::DateTime<Utc>>),
    >(
        r#"
        SELECT id, email, full_name, password_hash, is_active, is_staff, failed_login_count, locked_until
        FROM users
        WHERE email_normalized = $1 AND deleted_at IS NULL
        "#,
    )
    .bind(&email_norm)
    .fetch_optional(&state.pool)
    .await?;

    let Some((user_id, email, full_name, pw_hash, is_active, is_staff, failed_count, locked_until)) =
        user_row
    else {
        // Timing-equalized dummy Argon2 verification to hinder account enumeration.
        let _ = verify_password(&req.password, &state.dummy_password_hash);
        return Err(DomainError::Unauthorized.into());
    };

    if let Some(until) = locked_until {
        if until > Utc::now() {
            record_security_event(
                &state.pool,
                "medium",
                "auth.locked_attempt",
                Some(user_id),
                Some(&ip),
                req_id.as_deref(),
                serde_json::json!({}),
            )
            .await;
            return Err(DomainError::RateLimited.into());
        }
    }

    if !is_active || !verify_password(&req.password, &pw_hash) {
        let next_fail = failed_count.saturating_add(1);
        let lock_until = if next_fail >= 5 {
            Some(Utc::now() + Duration::minutes(15))
        } else {
            None
        };
        let _ = sqlx::query(
            "UPDATE users SET failed_login_count = $1, locked_until = $2 WHERE id = $3",
        )
        .bind(next_fail)
        .bind(lock_until)
        .bind(user_id)
        .execute(&state.pool)
        .await;
        record_security_event(
            &state.pool,
            if next_fail >= 5 { "high" } else { "low" },
            "auth.login_failed",
            Some(user_id),
            Some(&ip),
            req_id.as_deref(),
            serde_json::json!({ "failed_count": next_fail }),
        )
        .await;
        return Err(DomainError::Unauthorized.into());
    }

    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(user_id), true, None).await?;

    sqlx::query("UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?;

    let mfa_enabled: Option<bool> = sqlx::query_scalar(
        "SELECT is_enabled FROM mfa_credentials WHERE user_id = $1 AND method = 'totp'",
    )
    .bind(user_id)
    .fetch_optional(&mut *tx)
    .await?;

    let roles: Vec<String> = sqlx::query_scalar(
        "SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1",
    )
    .bind(user_id)
    .fetch_all(&mut *tx)
    .await?;

    // Fresh opaque session rotated on every login.
    let session_raw = generate_opaque_token();
    let session_hash = hash_token_sha256(&session_raw);
    let csrf_raw = generate_opaque_token();
    let csrf_hash = hash_token_sha256(&csrf_raw);
    let ttl_hours = if is_staff {
        state.config.admin_session_ttl_hours
    } else {
        state.config.session_ttl_hours
    };

    sqlx::query(
        r#"
        INSERT INTO sessions (user_id, token_hash, mfa_verified, reauthenticated_at, ip_address, csrf_secret_hash, expires_at)
        VALUES ($1, $2, $3, now(), $4, $5, $6)
        "#,
    )
    .bind(user_id)
    .bind(&session_hash[..])
    .bind(!is_staff) // Staff MUST pass MFA before mfa_verified becomes true!
    .bind(&ip)
    .bind(&csrf_hash[..])
    .bind(Utc::now() + Duration::hours(ttl_hours))
    .execute(&mut *tx)
    .await?;

    record_audit_log(
        &mut tx,
        Some(user_id),
        roles.first().map(String::as_str),
        "auth.login_success",
        "user",
        Some(&user_id.to_string()),
        req_id.as_deref(),
        "success",
        Some(&ip),
        serde_json::json!({ "is_staff": is_staff, "mfa_required": is_staff }),
    )
    .await?;

    tx.commit().await?;

    let cookie = build_cookie(
        SESSION_COOKIE_NAME,
        &session_raw,
        ttl_hours * 3600,
        state.config.cookie_secure,
        "Lax",
    );

    let mfa_enrolled = mfa_enabled.unwrap_or(false);
    let body = serde_json::json!({
        "user": {
            "id": user_id,
            "email": email,
            "full_name": full_name,
            "is_staff": is_staff,
            "mfa_verified": !is_staff,
            "mfa_enrolled": mfa_enrolled,
            "roles": roles,
        },
        "mfa_required": is_staff,
        "mfa_setup_required": is_staff && !mfa_enrolled,
    });

    let mut resp = (StatusCode::OK, Json(body)).into_response();
    resp.headers_mut().append(header::SET_COOKIE, cookie);
    Ok(resp)
}

pub async fn me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<AuthUserResponse>> {
    let p = require_auth(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;
    let mfa_enrolled: Option<bool> = sqlx::query_scalar(
        "SELECT is_enabled FROM mfa_credentials WHERE user_id = $1 AND method = 'totp'",
    )
    .bind(p.user_id)
    .fetch_optional(&mut *tx)
    .await?;
    tx.commit().await?;

    Ok(Json(AuthUserResponse {
        id: p.user_id,
        email: p.email,
        full_name: p.full_name,
        is_staff: p.is_staff,
        mfa_verified: p.mfa_verified,
        mfa_enrolled: mfa_enrolled.unwrap_or(false),
        roles: p.roles.iter().map(|r| r.as_str().to_string()).collect(),
    }))
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<impl IntoResponse> {
    if let Ok(p) = require_auth(&state, &headers).await {
        let _ = sqlx::query("UPDATE sessions SET revoked_at = now() WHERE id = $1")
            .bind(p.session_id)
            .execute(&state.pool)
            .await;
    }
    let mut resp = (
        StatusCode::OK,
        Json(serde_json::json!({ "status": "logged_out" })),
    )
        .into_response();
    resp.headers_mut().append(
        header::SET_COOKIE,
        clear_cookie(SESSION_COOKIE_NAME, state.config.cookie_secure),
    );
    Ok(resp)
}

/// Begins mandatory TOTP MFA enrollment for staff accounts.
pub async fn mfa_setup(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_auth(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;

    let existing_enabled: Option<bool> = sqlx::query_scalar(
        "SELECT is_enabled FROM mfa_credentials WHERE user_id = $1 AND method = 'totp'",
    )
    .bind(p.user_id)
    .fetch_optional(&mut *tx)
    .await?;
    if existing_enabled == Some(true) {
        return Err(
            DomainError::Conflict("MFA is already enabled on this account.".to_string()).into(),
        );
    }

    let secret = generate_totp_secret();
    let (enc, nonce) = encrypt_secret(&state.config.mfa_encryption_key, secret.as_bytes())?;

    sqlx::query(
        r#"
        INSERT INTO mfa_credentials (user_id, method, secret_enc, secret_nonce, is_enabled)
        VALUES ($1, 'totp', $2, $3, FALSE)
        ON CONFLICT (user_id, method) DO UPDATE
        SET secret_enc = EXCLUDED.secret_enc, secret_nonce = EXCLUDED.secret_nonce, is_enabled = FALSE
        "#,
    )
    .bind(p.user_id)
    .bind(&enc)
    .bind(&nonce)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    let otpauth = totp_otpauth_uri(&state.config.brand_name, &p.email, &secret);
    Ok(Json(serde_json::json!({
        "secret": secret,
        "otpauth_uri": otpauth,
    })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MfaCodeRequest {
    pub code: String,
}

/// Confirms MFA enrollment, generates hashed single-use recovery codes, and rotates session to mfa_verified=true.
pub async fn mfa_confirm(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<MfaCodeRequest>,
) -> ApiResult<impl IntoResponse> {
    let p = require_auth(&state, &headers).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;

    let row = sqlx::query_as::<_, (Uuid, Vec<u8>, Vec<u8>, Option<i64>)>(
        "SELECT id, secret_enc, secret_nonce, last_used_step FROM mfa_credentials WHERE user_id = $1 AND method = 'totp'",
    )
    .bind(p.user_id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((cred_id, enc, nonce, last_step)) = row else {
        return Err(DomainError::Validation("MFA setup has not been started.".to_string()).into());
    };

    let secret_bytes = decrypt_secret(&state.config.mfa_encryption_key, &enc, &nonce)?;
    let secret = String::from_utf8(secret_bytes)
        .map_err(|_| DomainError::Internal("Stored TOTP secret corrupt.".to_string()))?;

    let now_unix = Utc::now().timestamp().max(0) as u64;
    let Some(matched_step) = verify_totp_code(&secret, &req.code, now_unix, last_step) else {
        return Err(DomainError::Unauthorized.into());
    };

    sqlx::query("UPDATE mfa_credentials SET is_enabled = TRUE, verified_at = now(), last_used_step = $2 WHERE id = $1")
        .bind(cred_id)
        .bind(matched_step)
        .execute(&mut *tx)
        .await?;

    let recovery_codes = generate_recovery_codes(10);
    sqlx::query("DELETE FROM recovery_codes WHERE user_id = $1")
        .bind(p.user_id)
        .execute(&mut *tx)
        .await?;
    for code in &recovery_codes {
        let code_hash = hash_password(
            code,
            state.config.argon2_memory_kib,
            state.config.argon2_iterations,
            state.config.argon2_parallelism,
        )?;
        sqlx::query("INSERT INTO recovery_codes (user_id, code_hash) VALUES ($1, $2)")
            .bind(p.user_id)
            .bind(&code_hash)
            .execute(&mut *tx)
            .await?;
    }

    // Rotate session ID & token after privilege elevation (MFA completion).
    sqlx::query("UPDATE sessions SET revoked_at = now() WHERE id = $1")
        .bind(p.session_id)
        .execute(&mut *tx)
        .await?;
    let new_raw = generate_opaque_token();
    let new_hash = hash_token_sha256(&new_raw);
    let csrf_hash = hash_token_sha256(&generate_opaque_token());
    let ttl_hours = state.config.admin_session_ttl_hours;
    sqlx::query(
        "INSERT INTO sessions (user_id, token_hash, mfa_verified, reauthenticated_at, csrf_secret_hash, expires_at) VALUES ($1, $2, TRUE, now(), $3, $4)",
    )
    .bind(p.user_id)
    .bind(&new_hash[..])
    .bind(&csrf_hash[..])
    .bind(Utc::now() + Duration::hours(ttl_hours))
    .execute(&mut *tx)
    .await?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "auth.mfa_enabled",
        "user",
        Some(&p.user_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({}),
    )
    .await?;

    tx.commit().await?;

    let mut resp = (
        StatusCode::OK,
        Json(serde_json::json!({
            "mfa_enabled": true,
            "mfa_verified": true,
            "recovery_codes": recovery_codes,
        })),
    )
        .into_response();
    resp.headers_mut().append(
        header::SET_COOKIE,
        build_cookie(
            SESSION_COOKIE_NAME,
            &new_raw,
            ttl_hours * 3600,
            state.config.cookie_secure,
            "Lax",
        ),
    );
    Ok(resp)
}

/// Verifies TOTP code or single-use recovery code and rotates session to mfa_verified=true.
pub async fn mfa_verify(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<MfaCodeRequest>,
) -> ApiResult<impl IntoResponse> {
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    check_rate_limit(
        &state,
        &format!("auth:mfa:{ip}"),
        state.config.rate_limit_auth_per_minute,
    )?;
    let p = require_auth(&state, &headers).await?;

    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;

    let cred = sqlx::query_as::<_, (Uuid, Vec<u8>, Vec<u8>, Option<i64>, bool)>(
        "SELECT id, secret_enc, secret_nonce, last_used_step, is_enabled FROM mfa_credentials WHERE user_id = $1 AND method = 'totp'",
    )
    .bind(p.user_id)
    .fetch_optional(&mut *tx)
    .await?;

    let Some((cred_id, enc, nonce, last_step, is_enabled)) = cred else {
        return Err(DomainError::Unauthorized.into());
    };
    if !is_enabled {
        return Err(DomainError::Unauthorized.into());
    }

    let secret_bytes = decrypt_secret(&state.config.mfa_encryption_key, &enc, &nonce)?;
    let secret = String::from_utf8(secret_bytes)
        .map_err(|_| DomainError::Internal("Stored TOTP secret corrupt.".to_string()))?;

    let now_unix = Utc::now().timestamp().max(0) as u64;
    let mut verified = false;

    if let Some(matched_step) = verify_totp_code(&secret, &req.code, now_unix, last_step) {
        sqlx::query("UPDATE mfa_credentials SET last_used_step = $2 WHERE id = $1")
            .bind(cred_id)
            .bind(matched_step)
            .execute(&mut *tx)
            .await?;
        verified = true;
    } else {
        // Fallback: check unused hashed recovery codes.
        let candidate = req.code.trim().to_ascii_uppercase();
        let codes: Vec<(Uuid, String)> = sqlx::query_as(
            "SELECT id, code_hash FROM recovery_codes WHERE user_id = $1 AND used_at IS NULL",
        )
        .bind(p.user_id)
        .fetch_all(&mut *tx)
        .await?;
        for (rc_id, rc_hash) in codes {
            if verify_password(&candidate, &rc_hash) {
                sqlx::query("UPDATE recovery_codes SET used_at = now() WHERE id = $1")
                    .bind(rc_id)
                    .execute(&mut *tx)
                    .await?;
                verified = true;
                break;
            }
        }
    }

    if !verified {
        record_security_event(
            &state.pool,
            "medium",
            "auth.mfa_failed",
            Some(p.user_id),
            Some(&ip),
            request_id_from_headers(&headers).as_deref(),
            serde_json::json!({}),
        )
        .await;
        return Err(DomainError::Unauthorized.into());
    }

    // Rotate session token after MFA completion.
    sqlx::query("UPDATE sessions SET revoked_at = now() WHERE id = $1")
        .bind(p.session_id)
        .execute(&mut *tx)
        .await?;
    let new_raw = generate_opaque_token();
    let new_hash = hash_token_sha256(&new_raw);
    let csrf_hash = hash_token_sha256(&generate_opaque_token());
    let ttl_hours = state.config.admin_session_ttl_hours;
    sqlx::query(
        "INSERT INTO sessions (user_id, token_hash, mfa_verified, reauthenticated_at, csrf_secret_hash, expires_at) VALUES ($1, $2, TRUE, now(), $3, $4)",
    )
    .bind(p.user_id)
    .bind(&new_hash[..])
    .bind(&csrf_hash[..])
    .bind(Utc::now() + Duration::hours(ttl_hours))
    .execute(&mut *tx)
    .await?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "auth.mfa_verified",
        "user",
        Some(&p.user_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        Some(&ip),
        serde_json::json!({}),
    )
    .await?;

    tx.commit().await?;

    let mut resp = (
        StatusCode::OK,
        Json(serde_json::json!({ "mfa_verified": true })),
    )
        .into_response();
    resp.headers_mut().append(
        header::SET_COOKIE,
        build_cookie(
            SESSION_COOKIE_NAME,
            &new_raw,
            ttl_hours * 3600,
            state.config.cookie_secure,
            "Lax",
        ),
    );
    Ok(resp)
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReauthRequest {
    pub password: String,
}

pub async fn reauth(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ReauthRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_auth(&state, &headers).await?;
    let pw_hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1")
        .bind(p.user_id)
        .fetch_one(&state.pool)
        .await?;
    if !verify_password(&req.password, &pw_hash) {
        return Err(DomainError::Unauthorized.into());
    }
    sqlx::query("UPDATE sessions SET reauthenticated_at = now() WHERE id = $1")
        .bind(p.session_id)
        .execute(&state.pool)
        .await?;
    Ok(Json(serde_json::json!({ "reauthenticated": true })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ForgotPasswordRequest {
    pub email: String,
}

pub async fn forgot_password(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ForgotPasswordRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let ip = client_ip_key(&headers, state.config.trust_proxy_headers);
    check_rate_limit(
        &state,
        &format!("auth:forgot:{ip}"),
        state.config.rate_limit_auth_per_minute,
    )?;

    if let Ok(email_norm) = normalize_and_validate_email(&req.email) {
        if let Some(user_id) = sqlx::query_scalar::<_, Uuid>(
            "SELECT id FROM users WHERE email_normalized = $1 AND deleted_at IS NULL",
        )
        .bind(&email_norm)
        .fetch_optional(&state.pool)
        .await?
        {
            let raw = generate_opaque_token();
            let hash = hash_token_sha256(&raw);
            let _ = sqlx::query(
                "INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at) VALUES ($1, 'password_reset', $2, $3)",
            )
            .bind(user_id)
            .bind(&hash[..])
            .bind(Utc::now() + Duration::minutes(30))
            .execute(&state.pool)
            .await;

            let _ = sqlx::query(
                "INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key) VALUES ('email.password_reset', 'user', $1, $2, $3)",
            )
            .bind(user_id)
            .bind(serde_json::json!({ "to": email_norm, "reference_code": "RESET" }))
            .bind(format!("email.password_reset:{}:{}", user_id, Utc::now().timestamp()))
            .execute(&state.pool)
            .await;
        }
    }

    Ok(Json(serde_json::json!({
        "status": "ok",
        "message": "If an account exists for that email, reset instructions have been queued."
    })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ResetPasswordRequest {
    pub token: String,
    pub new_password: String,
}

pub async fn reset_password(
    State(state): State<AppState>,
    Json(req): Json<ResetPasswordRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    validate_password(&req.new_password)?;
    let hash = hash_token_sha256(req.token.trim());
    let mut tx = state.pool.begin().await?;
    let token_row = sqlx::query_as::<_, (Uuid, Uuid)>(
        r#"
        SELECT id, user_id FROM auth_tokens
        WHERE token_hash = $1 AND purpose = 'password_reset' AND consumed_at IS NULL AND expires_at > now()
        FOR UPDATE
        "#,
    )
    .bind(&hash[..])
    .fetch_optional(&mut *tx)
    .await?;

    let Some((token_id, user_id)) = token_row else {
        return Err(DomainError::Unauthorized.into());
    };

    let pw_hash = hash_password(
        &req.new_password,
        state.config.argon2_memory_kib,
        state.config.argon2_iterations,
        state.config.argon2_parallelism,
    )?;

    sqlx::query("UPDATE auth_tokens SET consumed_at = now() WHERE id = $1")
        .bind(token_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE users SET password_hash = $1, password_changed_at = now(), failed_login_count = 0, locked_until = NULL WHERE id = $2")
        .bind(&pw_hash)
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    // Revoke ALL active sessions on password reset!
    sqlx::query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL")
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    Ok(Json(serde_json::json!({ "status": "password_reset" })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VerifyEmailRequest {
    pub token: String,
}

pub async fn verify_email(
    State(state): State<AppState>,
    Json(req): Json<VerifyEmailRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let hash = hash_token_sha256(req.token.trim());
    let mut tx = state.pool.begin().await?;
    let row = sqlx::query_as::<_, (Uuid, Uuid)>(
        "SELECT id, user_id FROM auth_tokens WHERE token_hash = $1 AND purpose = 'email_verify' AND consumed_at IS NULL AND expires_at > now() FOR UPDATE",
    )
    .bind(&hash[..])
    .fetch_optional(&mut *tx)
    .await?;
    let Some((token_id, user_id)) = row else {
        return Err(DomainError::Unauthorized.into());
    };
    sqlx::query("UPDATE auth_tokens SET consumed_at = now() WHERE id = $1")
        .bind(token_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE users SET email_verified_at = now() WHERE id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Json(serde_json::json!({ "verified": true })))
}
