use std::time::Duration;

use axum::{
    body::Body,
    extract::State,
    http::{HeaderMap, HeaderValue, Method, Request, StatusCode, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use chrono::{DateTime, Utc};
use subtle::ConstantTimeEq;
use uuid::Uuid;

use fightfor_application::hash_token_sha256;
use fightfor_domain::{DomainError, Permission, Role, rbac::role_has_permission};

use crate::{error::ApiError, state::AppState};

pub const SESSION_COOKIE_NAME: &str = "ff_session";
pub const GUEST_COOKIE_NAME: &str = "ff_guest";

#[derive(Debug, Clone)]
pub struct AuthPrincipal {
    pub user_id: Uuid,
    pub email: String,
    pub full_name: String,
    pub session_id: Uuid,
    pub is_staff: bool,
    pub mfa_verified: bool,
    pub reauthenticated_at: Option<DateTime<Utc>>,
    pub roles: Vec<Role>,
}

impl AuthPrincipal {
    pub fn primary_role_code(&self) -> &'static str {
        self.roles
            .iter()
            .find(|r| r.is_staff())
            .or_else(|| self.roles.first())
            .map(|r| r.as_str())
            .unwrap_or("DONOR")
    }

    pub fn has_permission(&self, permission: Permission) -> bool {
        self.roles
            .iter()
            .any(|r| role_has_permission(*r, permission))
    }

    pub fn require_staff_permission(&self, permission: Permission) -> Result<(), ApiError> {
        if !self.is_staff {
            return Err(ApiError(DomainError::Forbidden));
        }
        if !self.mfa_verified {
            return Err(ApiError(DomainError::Forbidden));
        }
        if !self.has_permission(permission) {
            return Err(ApiError(DomainError::Forbidden));
        }
        Ok(())
    }

    pub fn require_reauth(&self, window_minutes: i64) -> Result<(), ApiError> {
        let Some(ts) = self.reauthenticated_at else {
            return Err(ApiError(DomainError::ReauthRequired));
        };
        if Utc::now().signed_duration_since(ts).num_minutes() > window_minutes {
            return Err(ApiError(DomainError::ReauthRequired));
        }
        Ok(())
    }
}

pub fn extract_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|s| s.split(';'))
        .find_map(|pair| {
            let (k, v) = pair.trim().split_once('=')?;
            if k.trim() == name {
                let val = v.trim();
                if !val.is_empty() {
                    Some(val.to_string())
                } else {
                    None
                }
            } else {
                None
            }
        })
}

pub fn build_cookie(
    name: &str,
    value: &str,
    max_age_secs: i64,
    secure: bool,
    same_site: &str,
) -> HeaderValue {
    let sec = if secure { "; Secure" } else { "" };
    let raw = format!(
        "{name}={value}; HttpOnly; Path=/; Max-Age={max_age_secs}; SameSite={same_site}{sec}"
    );
    HeaderValue::from_str(&raw).unwrap_or_else(|_| HeaderValue::from_static(""))
}

pub fn clear_cookie(name: &str, secure: bool) -> HeaderValue {
    let sec = if secure { "; Secure" } else { "" };
    let raw = format!("{name}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax{sec}");
    HeaderValue::from_str(&raw).unwrap_or_else(|_| HeaderValue::from_static(""))
}

pub fn request_id_from_headers(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .map(|s| fightfor_domain::validation::sanitize_for_log(s))
}

pub fn client_ip_key(headers: &HeaderMap, trust_proxy: bool) -> String {
    if trust_proxy {
        if let Some(ip) = headers
            .get("cf-connecting-ip")
            .or_else(|| headers.get("x-forwarded-for"))
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.split(',').next())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return ip.to_string();
        }
    }
    "direct-client".to_string()
}

pub async fn load_session_principal(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<Option<AuthPrincipal>, ApiError> {
    let Some(raw_token) = extract_cookie(headers, SESSION_COOKIE_NAME) else {
        return Ok(None);
    };
    let hash = hash_token_sha256(&raw_token);
    let row = sqlx::query_as::<_, (Uuid, Uuid, String, String, bool, bool, bool, Option<DateTime<Utc>>)>(
        r#"
        SELECT s.id, u.id, u.email, u.full_name, u.is_active, u.is_staff, s.mfa_verified, s.reauthenticated_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
          AND u.deleted_at IS NULL
        "#,
    )
    .bind(&hash[..])
    .fetch_optional(&state.pool)
    .await?;

    let Some((
        session_id,
        user_id,
        email,
        full_name,
        is_active,
        is_staff,
        mfa_verified,
        reauthenticated_at,
    )) = row
    else {
        return Ok(None);
    };

    if !is_active {
        return Ok(None);
    }

    let role_codes: Vec<String> = sqlx::query_scalar(
        "SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1",
    )
    .bind(user_id)
    .fetch_all(&state.pool)
    .await?;

    let roles: Vec<Role> = role_codes
        .iter()
        .filter_map(|c| Role::parse_code(c))
        .collect();

    Ok(Some(AuthPrincipal {
        user_id,
        email,
        full_name,
        session_id,
        is_staff,
        mfa_verified,
        reauthenticated_at,
        roles,
    }))
}

pub async fn require_auth(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<AuthPrincipal, ApiError> {
    load_session_principal(state, headers)
        .await?
        .ok_or(ApiError(DomainError::Unauthorized))
}

pub async fn require_admin(
    state: &AppState,
    headers: &HeaderMap,
    permission: Permission,
) -> Result<AuthPrincipal, ApiError> {
    let principal = require_auth(state, headers).await?;
    principal.require_staff_permission(permission)?;
    Ok(principal)
}

pub async fn require_guest_donation_id(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<Uuid, ApiError> {
    let Some(raw_token) = extract_cookie(headers, GUEST_COOKIE_NAME) else {
        return Err(ApiError(DomainError::Unauthorized));
    };
    let hash = hash_token_sha256(&raw_token);
    let donation_id: Option<Uuid> = sqlx::query_scalar(
        r#"
        SELECT donation_id FROM guest_access_credentials
        WHERE token_hash = $1
          AND kind = 'session_token'
          AND revoked_at IS NULL
          AND expires_at > now()
        "#,
    )
    .bind(&hash[..])
    .fetch_optional(&state.pool)
    .await?;

    donation_id.ok_or(ApiError(DomainError::Unauthorized))
}

pub fn check_rate_limit(state: &AppState, bucket: &str, limit: u32) -> Result<(), ApiError> {
    if state
        .rate_limiter
        .check_and_record(bucket, limit, Duration::from_secs(60))
    {
        Ok(())
    } else {
        Err(ApiError(DomainError::RateLimited))
    }
}

/// Applies strict security response headers on every API response.
pub async fn security_headers_middleware(req: Request<Body>, next: Next) -> Response {
    let mut res = next.run(req).await;
    let headers = res.headers_mut();
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(
        header::HeaderName::from_static("content-security-policy"),
        HeaderValue::from_static("default-src 'none'; frame-ancestors 'none'"),
    );
    headers.insert(
        header::HeaderName::from_static("permissions-policy"),
        HeaderValue::from_static("camera=(), microphone=(), geolocation=(), payment=()"),
    );
    res
}

/// Authenticates internal BFF-to-backend requests using a constant-time shared secret
/// whenever `INTERNAL_BFF_SECRET` is configured (mandatory in production).
/// Exempts health probes and HMAC-verified payment webhooks.
pub async fn internal_bff_auth_middleware(
    State(state): State<AppState>,
    req: Request<Body>,
    next: Next,
) -> Response {
    let path = req.uri().path();
    let exempt = path == "/healthz" || path == "/readyz" || path.starts_with("/api/v1/webhooks/");

    if !exempt {
        if let Some(expected) = state.config.internal_bff_secret.as_deref() {
            let provided = req
                .headers()
                .get("x-internal-bff-secret")
                .and_then(|v| v.to_str().ok())
                .unwrap_or("");
            let matched: bool = expected.as_bytes().ct_eq(provided.as_bytes()).into();
            if !matched {
                return (
                    StatusCode::UNAUTHORIZED,
                    axum::Json(serde_json::json!({
                        "error": "unauthorized",
                        "message": "Direct backend access is not permitted."
                    })),
                )
                    .into_response();
            }
        }
    }

    next.run(req).await
}

fn origin_from_referer(referer: &str) -> Option<&str> {
    let (scheme, rest) = referer.split_once("://")?;
    let host_end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let origin_end = scheme.len() + 3 + host_end;
    referer.get(..origin_end)
}

/// Strict Origin / Sec-Fetch-Site validation for browser state-changing requests (CSRF defense in depth).
/// Exempts raw-body provider webhook ingress (which uses cryptographic HMAC verification).
pub async fn origin_csrf_middleware(
    State(state): State<AppState>,
    req: Request<Body>,
    next: Next,
) -> Response {
    let method = req.method().clone();
    let path = req.uri().path().to_string();
    let mutating = matches!(
        method,
        Method::POST | Method::PUT | Method::PATCH | Method::DELETE
    );

    if mutating && !path.starts_with("/api/v1/webhooks/") {
        if let Some(fetch_site) = req
            .headers()
            .get("sec-fetch-site")
            .and_then(|v| v.to_str().ok())
        {
            if fetch_site.eq_ignore_ascii_case("cross-site") {
                return (
                    StatusCode::FORBIDDEN,
                    axum::Json(serde_json::json!({
                        "error": "csrf_origin_rejected",
                        "message": "Cross-site request is not permitted."
                    })),
                )
                    .into_response();
            }
        }

        let candidate_origin = req
            .headers()
            .get(header::ORIGIN)
            .and_then(|v| v.to_str().ok())
            .or_else(|| {
                req.headers()
                    .get(header::REFERER)
                    .and_then(|v| v.to_str().ok())
                    .and_then(origin_from_referer)
            });

        if let Some(origin) = candidate_origin {
            let allowed = state
                .config
                .allowed_origins
                .iter()
                .any(|o| o.eq_ignore_ascii_case(origin));
            if !allowed {
                return (
                    StatusCode::FORBIDDEN,
                    axum::Json(serde_json::json!({
                        "error": "csrf_origin_rejected",
                        "message": "Request origin is not permitted."
                    })),
                )
                    .into_response();
            }
        }
    }

    next.run(req).await
}
