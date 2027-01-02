#![forbid(unsafe_code)]

pub mod error;
pub mod routes;
pub mod security;
pub mod state;

use std::time::Duration;

use axum::{
    Json, Router,
    extract::DefaultBodyLimit,
    http::header,
    middleware,
    routing::{delete, get, patch, post},
};
use tower_http::{
    catch_panic::CatchPanicLayer,
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    timeout::TimeoutLayer,
    trace::TraceLayer,
};

use crate::{
    routes::{admin, auth, donations, donor, public},
    security::{internal_bff_auth_middleware, origin_csrf_middleware, security_headers_middleware},
    state::AppState,
};

/// Returns a structured OpenAPI 3.1 document describing all public, donor, webhook, and admin routes.
async fn openapi_spec() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "openapi": "3.1.0",
        "info": {
            "title": "The Fighter Project API",
            "version": "0.1.0",
            "description": "Nonprofit boxing equipment sponsorship API. INR-only launch; live payments disabled pending legal onboarding."
        },
        "paths": {
            "/healthz": { "get": { "summary": "Liveness probe" } },
            "/readyz": { "get": { "summary": "Database readiness probe" } },
            "/api/v1/config/public": { "get": { "summary": "Public brand, compliance, and feature configuration" } },
            "/api/v1/announcements": { "get": { "summary": "Published platform announcements for the edge note and announcements page" } },
            "/api/v1/impact/stats": { "get": { "summary": "Real database-derived impact metrics" } },
            "/api/v1/transparency": { "get": { "summary": "Ledger-derived financial transparency breakdown" } },
            "/api/v1/fighters": { "get": { "summary": "Search & filter published fighters" } },
            "/api/v1/fighters/{slug}": { "get": { "summary": "Public fighter profile" } },
            "/api/v1/equipment-categories": { "get": { "summary": "Equipment sponsorship categories" } },
            "/api/v1/stories": { "get": { "summary": "Published editorial fighter stories" } },
            "/api/v1/proofs": { "get": { "summary": "Redacted public equipment delivery proofs" } },
            "/api/v1/ads/config": { "get": { "summary": "Approved ad placements respecting kill switch and page allowlists" } },
            "/api/v1/auth/register": { "post": { "summary": "Optional donor registration" } },
            "/api/v1/auth/login": { "post": { "summary": "Donor/Staff login with mandatory staff MFA gate" } },
            "/api/v1/auth/mfa/setup": { "post": { "summary": "Begin TOTP MFA enrollment" } },
            "/api/v1/auth/mfa/confirm": { "post": { "summary": "Confirm TOTP MFA enrollment and generate recovery codes" } },
            "/api/v1/auth/mfa/verify": { "post": { "summary": "Verify TOTP or single-use recovery code" } },
            "/api/v1/donations/checkout": { "post": { "summary": "Create guest or registered donation order with locked reservation" } },
            "/api/v1/webhooks/razorpay": { "post": { "summary": "Raw-body HMAC-SHA256 verified idempotent webhook ingress" } },
            "/api/v1/guest/exchange": { "post": { "summary": "Exchange one-time guest credential for scoped HttpOnly cookie" } },
            "/api/v1/guest/tracking": { "get": { "summary": "Read single authorized guest donation tracking view" } },
            "/api/v1/donor/donations": { "get": { "summary": "Authenticated donor's own donations" } },
            "/api/v1/admin/overview": { "get": { "summary": "Staff dashboard metrics (MFA + RBAC)" } },
            "/api/v1/admin/fighters": { "get": { "summary": "Admin fighter list" }, "post": { "summary": "Create draft fighter" } },
            "/api/v1/admin/refunds/{id}/decide": { "post": { "summary": "Dual-control refund approval" } },
            "/api/v1/admin/purchase-orders/{id}/approve": { "post": { "summary": "Dual-control PO approval & ledger posting" } },
            "/api/v1/admin/reports/ledger.csv": { "get": { "summary": "Formula-injection-safe CSV ledger export" } }
        }
    }))
}

pub fn build_router(state: AppState) -> Router {
    let x_request_id = header::HeaderName::from_static("x-request-id");
    let max_body = state.config.max_request_body_bytes;
    let timeout = Duration::from_secs(state.config.request_timeout_seconds);

    let api_v1 = Router::new()
        // Public
        .route("/config/public", get(public::public_config))
        .route("/announcements", get(public::list_announcements))
        .route("/impact/stats", get(public::impact_stats))
        .route("/transparency", get(public::transparency_report))
        .route("/equipment-categories", get(public::equipment_categories))
        .route("/fighters", get(public::list_fighters))
        .route("/fighters/{slug}", get(public::get_fighter_by_slug))
        .route("/stories", get(public::list_stories))
        .route("/stories/{slug}", get(public::get_story))
        .route("/pages/{slug}", get(public::get_content_page))
        .route("/proofs", get(public::list_public_proofs))
        .route("/ads/config", get(public::public_ads_config))
        // Auth
        .route("/auth/register", post(auth::register))
        .route("/auth/verify-email", post(auth::verify_email))
        .route("/auth/login", post(auth::login))
        .route("/auth/logout", post(auth::logout))
        .route("/auth/me", get(auth::me))
        .route("/auth/mfa/setup", post(auth::mfa_setup))
        .route("/auth/mfa/confirm", post(auth::mfa_confirm))
        .route("/auth/mfa/verify", post(auth::mfa_verify))
        .route("/auth/reauth", post(auth::reauth))
        .route("/auth/forgot-password", post(auth::forgot_password))
        .route("/auth/reset-password", post(auth::reset_password))
        // Donations, Webhook & Guest tracking
        .route("/donations/checkout", post(donations::checkout))
        .route(
            "/donations/{id}/sandbox-confirm",
            post(donations::sandbox_confirm),
        )
        .route("/webhooks/razorpay", post(donations::razorpay_webhook))
        .route("/guest/exchange", post(donations::guest_exchange))
        .route("/guest/tracking", get(donations::guest_tracking))
        .route("/guest/recover", post(donations::guest_recover))
        // Authenticated Donor Dashboard (IDOR-proof)
        .route("/donor/donations", get(donor::list_my_donations))
        .route("/donor/donations/{id}", get(donor::get_my_donation))
        .route("/donor/receipts/{id}", get(donor::get_my_receipt))
        .route("/donor/profile", patch(donor::update_my_profile))
        .route("/donor/sessions", get(donor::list_my_sessions))
        .route("/donor/sessions/{id}", delete(donor::revoke_my_session))
        .route(
            "/donor/account/delete-request",
            post(donor::request_account_deletion),
        )
        // Admin Console (Mandatory Staff MFA + Granular RBAC)
        .route("/admin/overview", get(admin::admin_overview))
        .route(
            "/admin/fighters",
            get(admin::list_fighters_admin).post(admin::create_fighter),
        )
        .route(
            "/admin/fighters/{id}/consents",
            post(admin::add_fighter_consent),
        )
        .route("/admin/fighters/{id}/verify", post(admin::verify_fighter))
        .route("/admin/fighters/{id}/publish", post(admin::publish_fighter))
        .route("/admin/fighters/{id}/archive", post(admin::archive_fighter))
        .route(
            "/admin/fighters/{id}/media",
            post(admin::upload_fighter_media)
                .layer(DefaultBodyLimit::max(state.config.max_upload_bytes)),
        )
        .route(
            "/admin/fighters/{id}/documents",
            post(admin::upload_fighter_document)
                .layer(DefaultBodyLimit::max(state.config.max_upload_bytes)),
        )
        .route(
            "/admin/documents/{doc_id}/download",
            get(admin::download_fighter_document),
        )
        .route(
            "/admin/campaigns",
            get(admin::list_campaigns_admin).post(admin::create_campaign),
        )
        .route(
            "/admin/campaigns/{id}/transition",
            post(admin::transition_campaign),
        )
        .route("/admin/donations", get(admin::list_donations_admin))
        .route("/admin/ledger/accounts", get(admin::list_ledger_accounts))
        .route("/admin/reports/ledger.csv", get(admin::export_ledger_csv))
        .route(
            "/admin/refunds",
            get(admin::list_refunds).post(admin::request_refund),
        )
        .route("/admin/refunds/{id}/decide", post(admin::decide_refund))
        .route("/admin/reconciliation", get(admin::list_reconciliation))
        .route(
            "/admin/vendors",
            get(admin::list_vendors).post(admin::create_vendor),
        )
        .route("/admin/purchase-orders", post(admin::create_purchase_order))
        .route(
            "/admin/purchase-orders/{id}/approve",
            post(admin::approve_purchase_order),
        )
        .route("/admin/delivery-proofs", post(admin::create_delivery_proof))
        .route("/admin/ads", get(admin::get_ads_admin))
        .route(
            "/admin/ads/providers/{code}",
            patch(admin::update_ad_provider),
        )
        .route(
            "/admin/ads/placements/{key}",
            patch(admin::update_ad_placement),
        )
        .route("/admin/ads/revenue", post(admin::record_ad_revenue))
        .route("/admin/audit-logs", get(admin::list_audit_logs))
        .route("/admin/security-events", get(admin::list_security_events))
        .route("/admin/staff/{id}/roles", post(admin::assign_staff_role))
        .route("/admin/settings", get(admin::get_settings_admin))
        .route("/admin/settings/{key}", patch(admin::update_setting_admin));

    Router::new()
        .route("/healthz", get(public::healthz))
        .route("/readyz", get(public::readyz))
        .route("/api/v1/openapi.json", get(openapi_spec))
        .nest("/api/v1", api_v1)
        .layer(DefaultBodyLimit::max(max_body))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            origin_csrf_middleware,
        ))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            internal_bff_auth_middleware,
        ))
        .layer(middleware::from_fn(security_headers_middleware))
        .layer(TimeoutLayer::new(timeout))
        .layer(CatchPanicLayer::new())
        .layer(PropagateRequestIdLayer::new(x_request_id.clone()))
        .layer(SetRequestIdLayer::new(x_request_id, MakeRequestUuid))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
