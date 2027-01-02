use axum::{
    Json,
    extract::{Multipart, Path, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::IntoResponse,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::Deserialize;
use uuid::Uuid;

use fightfor_application::generate_reference_code;
use fightfor_domain::{
    BalancedTransaction, CampaignState, DomainError, LedgerAccountCode, LedgerLine, Paise,
    Permission, Role, TransitionContext, can_approve_dual_control, sniff_file_type,
    validation::{
        ALLOWED_AD_PAGES, csv_safe_cell, validate_ad_publisher_id, validate_ad_slot_id,
        validate_boxing_category, validate_slug, validate_storage_key,
    },
};
use fightfor_infrastructure::{
    ledger_service::{LedgerPostingMeta, post_balanced_transaction},
    record_audit_log, set_rls_context,
};

use crate::{
    error::ApiResult,
    security::{request_id_from_headers, require_admin},
    state::AppState,
};

// ============================================================================
// OVERVIEW
// ============================================================================

pub async fn admin_overview(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::FightersReadAdmin).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;

    let (donations_count, donations_paise): (i64, i64) = sqlx::query_as(
        "SELECT COUNT(*)::bigint, COALESCE(SUM(amount_paise), 0)::bigint FROM donations WHERE status IN ('succeeded', 'partially_refunded')",
    )
    .fetch_one(&mut *tx)
    .await?;
    let active_campaigns: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM campaigns WHERE state IN ('PUBLISHED', 'FUNDING')",
    )
    .fetch_one(&mut *tx)
    .await?;
    let pending_purchases: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM campaigns WHERE state IN ('FUNDED', 'PROCUREMENT_PENDING')",
    )
    .fetch_one(&mut *tx)
    .await?;
    let completed_deliveries: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM delivery_proofs")
        .fetch_one(&mut *tx)
        .await?;
    let refund_obligations_paise: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM refunds WHERE status IN ('requested', 'pending_approval', 'approved', 'submitted')",
    )
    .fetch_one(&mut *tx)
    .await?;
    let open_reconciliation_issues: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM reconciliation_records WHERE status <> 'resolved'",
    )
    .fetch_one(&mut *tx)
    .await?;
    let draft_fighters: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM fighters WHERE status IN ('draft', 'pending_verification')",
    )
    .fetch_one(&mut *tx)
    .await?;
    let ad_revenue_received_paise: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM ad_revenue_records WHERE status = 'received'",
    )
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    Ok(Json(serde_json::json!({
        "verified_donations_count": donations_count,
        "verified_donations_paise": donations_paise,
        "active_campaigns": active_campaigns,
        "pending_purchases": pending_purchases,
        "completed_deliveries": completed_deliveries,
        "refund_obligations_paise": refund_obligations_paise,
        "open_reconciliation_issues": open_reconciliation_issues,
        "draft_fighters": draft_fighters,
        "ad_revenue_received_paise": ad_revenue_received_paise,
    })))
}

// ============================================================================
// FIGHTERS MANAGEMENT (NO PUBLIC REGISTRATION; ADMIN ONLY)
// ============================================================================

pub async fn list_fighters_admin(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::FightersReadAdmin).await?;
    let rows: Vec<(
        Uuid,
        String,
        String,
        String,
        String,
        String,
        String,
        bool,
        bool,
        bool,
        DateTime<Utc>,
    )> = sqlx::query_as(
        r#"
            SELECT id, slug, display_name, public_state, public_city, boxing_category,
                   status, is_featured, verification_badge, is_minor, created_at
            FROM fighters
            ORDER BY created_at DESC
            LIMIT 200
            "#,
    )
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(
        rows.into_iter()
            .map(
                |(id, slug, name, st, city, cat, status, feat, ver, minor, created)| {
                    serde_json::json!({
                        "id": id,
                        "slug": slug,
                        "display_name": name,
                        "public_state": st,
                        "public_city": city,
                        "boxing_category": cat,
                        "status": status,
                        "is_featured": feat,
                        "verification_badge": ver,
                        "is_minor": minor,
                        "created_at": created,
                    })
                },
            )
            .collect(),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateFighterRequest {
    pub slug: String,
    pub display_name: String,
    pub public_state: String,
    pub public_city: String,
    pub boxing_category: String,
    pub weight_class: Option<String>,
    pub stance: Option<String>,
    pub short_story: String,
    pub full_story: String,
    pub is_minor: bool,
    pub is_featured: Option<bool>,
    pub private_full_legal_name: Option<String>,
    pub private_address: Option<String>,
    pub private_phone: Option<String>,
    pub private_coach_contact: Option<String>,
    pub private_birth_year: Option<i32>,
}

pub async fn create_fighter(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateFighterRequest>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::FightersWrite).await?;
    validate_slug(&req.slug)?;
    validate_boxing_category(&req.boxing_category)?;
    if req.short_story.chars().count() > 500 {
        return Err(DomainError::Validation(
            "Short story must not exceed 500 characters.".to_string(),
        )
        .into());
    }

    let mut tx = state.pool.begin().await?;
    let (id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO fighters
            (slug, display_name, public_state, public_city, boxing_category, weight_class, stance,
             short_story, full_story, is_minor, status, is_featured, verification_badge,
             private_full_legal_name, private_address, private_phone, private_coach_contact, private_birth_year,
             created_by, updated_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11,FALSE,$12,$13,$14,$15,$16,$17,$17)
        RETURNING id
        "#,
    )
    .bind(&req.slug)
    .bind(req.display_name.trim())
    .bind(req.public_state.trim())
    .bind(req.public_city.trim())
    .bind(&req.boxing_category)
    .bind(&req.weight_class)
    .bind(&req.stance)
    .bind(req.short_story.trim())
    .bind(req.full_story.trim())
    .bind(req.is_minor)
    .bind(req.is_featured.unwrap_or(false))
    .bind(&req.private_full_legal_name)
    .bind(&req.private_address)
    .bind(&req.private_phone)
    .bind(&req.private_coach_contact)
    .bind(req.private_birth_year)
    .bind(p.user_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(db) if db.code().as_deref() == Some("23505") => {
            DomainError::Conflict("A fighter with this slug already exists.".to_string())
        }
        other => DomainError::Internal(format!("Create fighter failed: {other}")),
    })?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "fighter.created_draft",
        "fighter",
        Some(&id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "slug": req.slug, "is_minor": req.is_minor }),
    )
    .await?;

    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({ "id": id, "slug": req.slug, "status": "draft" })),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ConsentRecordRequest {
    pub consent_scope: String,
    pub version: String,
    pub granted: bool,
    pub guardian_name: Option<String>,
    pub guardian_relation: Option<String>,
}

pub async fn add_fighter_consent(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(fighter_id): Path<Uuid>,
    Json(req): Json<ConsentRecordRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::FightersVerify).await?;
    let subj = if req.consent_scope == "minor_guardian" {
        "guardian"
    } else {
        "fighter"
    };
    let (id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO consent_records (subject_type, fighter_id, consent_scope, version, granted, guardian_name, guardian_relation, recorded_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
        "#,
    )
    .bind(subj)
    .bind(fighter_id)
    .bind(&req.consent_scope)
    .bind(&req.version)
    .bind(req.granted)
    .bind(&req.guardian_name)
    .bind(&req.guardian_relation)
    .bind(p.user_id)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(
        serde_json::json!({ "id": id, "granted": req.granted }),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VerifyFighterRequest {
    pub decision: String,
    pub notes_redacted: String,
    pub consent_verified: bool,
    pub guardian_consent_verified: bool,
}

pub async fn verify_fighter(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(fighter_id): Path<Uuid>,
    Json(req): Json<VerifyFighterRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::FightersVerify).await?;
    if !matches!(
        req.decision.as_str(),
        "approved" | "rejected" | "revoked" | "needs_info"
    ) {
        return Err(DomainError::Validation("Invalid verification decision.".to_string()).into());
    }

    let mut tx = state.pool.begin().await?;
    let is_minor: Option<bool> =
        sqlx::query_scalar("SELECT is_minor FROM fighters WHERE id = $1 FOR UPDATE")
            .bind(fighter_id)
            .fetch_optional(&mut *tx)
            .await?;
    let Some(is_minor) = is_minor else {
        return Err(DomainError::NotFound.into());
    };

    if req.decision == "approved" {
        if !req.consent_verified {
            return Err(DomainError::ComplianceBlocked(
                "Profile publication consent must be verified before approval.".to_string(),
            )
            .into());
        }
        if is_minor && !req.guardian_consent_verified {
            return Err(DomainError::ComplianceBlocked(
                "Explicit guardian consent verification is mandatory for minor athletes."
                    .to_string(),
            )
            .into());
        }
    }

    sqlx::query(
        "INSERT INTO fighter_verifications (fighter_id, verifier_id, decision, notes_redacted, consent_verified, guardian_consent_verified) VALUES ($1,$2,$3,$4,$5,$6)",
    )
    .bind(fighter_id)
    .bind(p.user_id)
    .bind(&req.decision)
    .bind(req.notes_redacted.trim())
    .bind(req.consent_verified)
    .bind(req.guardian_consent_verified)
    .execute(&mut *tx)
    .await?;

    let (new_status, badge) = match req.decision.as_str() {
        "approved" => ("verified", true),
        "rejected" => ("rejected", false),
        "revoked" => ("unpublished", false),
        _ => ("pending_verification", false),
    };
    sqlx::query(
        "UPDATE fighters SET status = $1, verification_badge = $2, updated_by = $3 WHERE id = $4",
    )
    .bind(new_status)
    .bind(badge)
    .bind(p.user_id)
    .bind(fighter_id)
    .execute(&mut *tx)
    .await?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "fighter.verification_recorded",
        "fighter",
        Some(&fighter_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "decision": req.decision, "is_minor": is_minor }),
    )
    .await?;

    tx.commit().await?;
    Ok(Json(
        serde_json::json!({ "status": new_status, "verification_badge": badge }),
    ))
}

pub async fn publish_fighter(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(fighter_id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::FightersPublish).await?;
    let mut tx = state.pool.begin().await?;
    let row = sqlx::query_as::<_, (String, bool)>(
        "SELECT status, verification_badge FROM fighters WHERE id = $1 FOR UPDATE",
    )
    .bind(fighter_id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((status, badge)) = row else {
        return Err(DomainError::NotFound.into());
    };
    if !badge || !matches!(status.as_str(), "verified" | "unpublished") {
        return Err(DomainError::InvalidTransition(
            "Only verified fighters with consent checks can be published.".to_string(),
        )
        .into());
    }

    sqlx::query("UPDATE fighters SET status = 'published', published_at = COALESCE(published_at, now()), updated_by = $2 WHERE id = $1")
        .bind(fighter_id)
        .bind(p.user_id)
        .execute(&mut *tx)
        .await?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "fighter.published",
        "fighter",
        Some(&fighter_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({}),
    )
    .await?;

    tx.commit().await?;
    Ok(Json(serde_json::json!({ "status": "published" })))
}

pub async fn archive_fighter(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(fighter_id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::FightersPublish).await?;
    let mut tx = state.pool.begin().await?;
    sqlx::query("UPDATE fighters SET status = 'archived', is_featured = FALSE, archived_at = now(), updated_by = $2 WHERE id = $1")
        .bind(fighter_id)
        .bind(p.user_id)
        .execute(&mut *tx)
        .await?;
    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "fighter.archived",
        "fighter",
        Some(&fighter_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({}),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(serde_json::json!({ "status": "archived" })))
}

/// Upload validated fighter media (magic-byte check, SVG/EXE blocked, JPEG EXIF stripped).
pub async fn upload_fighter_media(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(fighter_id): Path<Uuid>,
    mut multipart: Multipart,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::FightersWrite).await?;
    let mut file_bytes: Option<Vec<u8>> = None;
    let mut alt_text = String::from("Verified fighter equipment photograph");
    let mut media_role = String::from("portrait");

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| DomainError::Validation("Invalid multipart upload payload.".to_string()))?
    {
        match field.name() {
            Some("file") => {
                let bytes = field.bytes().await.map_err(|_| {
                    DomainError::Validation("Failed reading upload bytes.".to_string())
                })?;
                file_bytes = Some(bytes.to_vec());
            }
            Some("alt_text") => {
                if let Ok(t) = field.text().await {
                    alt_text = t.trim().chars().take(240).collect();
                }
            }
            Some("media_role") => {
                if let Ok(r) = field.text().await {
                    if matches!(
                        r.as_str(),
                        "portrait" | "cover" | "gallery" | "delivery_proof"
                    ) {
                        media_role = r;
                    }
                }
            }
            _ => {}
        }
    }

    let raw =
        file_bytes.ok_or_else(|| DomainError::Validation("Missing file field.".to_string()))?;
    let kind = sniff_file_type(&raw, state.config.max_upload_bytes, false)
        .map_err(|e| DomainError::Validation(e.to_string()))?;

    let object_key = format!(
        "fighters/{fighter_id}/{}.{}",
        Uuid::new_v4(),
        kind.extension()
    );
    let stored = state
        .storage
        .store_public(&object_key, &raw, kind.mime_type())
        .await?;
    let public_path = stored.public_path.unwrap_or_default();

    let (media_id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO fighter_media
            (fighter_id, media_role, storage_key, public_path, alt_text, mime_type, size_bytes, sha256_hex, exif_stripped, scan_status, is_public, uploaded_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'unavailable',TRUE,$10)
        RETURNING id
        "#,
    )
    .bind(fighter_id)
    .bind(&media_role)
    .bind(&stored.key)
    .bind(&public_path)
    .bind(&alt_text)
    .bind(&stored.mime_type)
    .bind(stored.size_bytes as i64)
    .bind(&stored.sha256_hex)
    .bind(kind.mime_type() == "image/jpeg")
    .bind(p.user_id)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(serde_json::json!({
        "id": media_id,
        "public_path": public_path,
        "mime_type": stored.mime_type,
        "exif_stripped": kind.mime_type() == "image/jpeg",
        "scan_status": "unavailable",
    })))
}

/// Upload private verification document (stored strictly outside public bucket).
pub async fn upload_fighter_document(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(fighter_id): Path<Uuid>,
    mut multipart: Multipart,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::FightersVerify).await?;
    let mut file_bytes: Option<Vec<u8>> = None;
    let mut doc_type = String::from("identity_verification");
    let mut orig_name = String::from("document");

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| DomainError::Validation("Invalid multipart upload payload.".to_string()))?
    {
        match field.name() {
            Some("file") => {
                if let Some(fname) = field.file_name() {
                    orig_name = fightfor_domain::validation::sanitize_for_log(fname);
                }
                let bytes = field.bytes().await.map_err(|_| {
                    DomainError::Validation("Failed reading upload bytes.".to_string())
                })?;
                file_bytes = Some(bytes.to_vec());
            }
            Some("document_type") => {
                if let Ok(t) = field.text().await {
                    if matches!(
                        t.as_str(),
                        "identity_verification"
                            | "club_letter"
                            | "guardian_consent"
                            | "coach_attestation"
                            | "medical_clearance"
                            | "other"
                    ) {
                        doc_type = t;
                    }
                }
            }
            _ => {}
        }
    }

    let raw =
        file_bytes.ok_or_else(|| DomainError::Validation("Missing file field.".to_string()))?;
    let kind = sniff_file_type(&raw, state.config.max_upload_bytes, true)
        .map_err(|e| DomainError::Validation(e.to_string()))?;
    let object_key = format!("docs/{fighter_id}/{}.{}", Uuid::new_v4(), kind.extension());
    let stored = state
        .storage
        .store_private(&object_key, &raw, kind.mime_type())
        .await?;

    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;
    let (doc_id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO fighter_documents
            (fighter_id, document_type, storage_key, original_name, mime_type, size_bytes, sha256_hex, scan_status, uploaded_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'unavailable',$8)
        RETURNING id
        "#,
    )
    .bind(fighter_id)
    .bind(&doc_type)
    .bind(&stored.key)
    .bind(&orig_name)
    .bind(&stored.mime_type)
    .bind(stored.size_bytes as i64)
    .bind(&stored.sha256_hex)
    .bind(p.user_id)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    Ok(Json(
        serde_json::json!({ "id": doc_id, "document_type": doc_type }),
    ))
}

/// Authorized private document download — strictly RBAC + RLS + attachment + nosniff.
pub async fn download_fighter_document(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(doc_id): Path<Uuid>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::FightersDocumentsRead).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;
    let row: Option<(String, String)> =
        sqlx::query_as("SELECT storage_key, mime_type FROM fighter_documents WHERE id = $1")
            .bind(doc_id)
            .fetch_optional(&mut *tx)
            .await?;
    tx.commit().await?;

    let Some((key, mime)) = row else {
        return Err(DomainError::NotFound.into());
    };
    validate_storage_key(&key)?;
    let bytes = state.storage.read_private(&key).await?;

    let mut resp_headers = HeaderMap::new();
    resp_headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_str(&mime)
            .unwrap_or_else(|_| HeaderValue::from_static("application/octet-stream")),
    );
    resp_headers.insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_static("attachment"),
    );
    resp_headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    Ok((StatusCode::OK, resp_headers, bytes))
}

// ============================================================================
// CAMPAIGNS
// ============================================================================

pub async fn list_campaigns_admin(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::CampaignsReadAdmin).await?;
    let rows: Vec<(Uuid, String, String, String, i64, i64, i64, String, DateTime<Utc>)> =
        sqlx::query_as(
            r#"
            SELECT c.id, c.slug, c.title, f.display_name, c.goal_paise, c.verified_raised_paise, c.active_reserved_paise, c.state, c.created_at
            FROM campaigns c
            JOIN fighters f ON f.id = c.fighter_id
            ORDER BY c.created_at DESC
            LIMIT 200
            "#,
        )
        .fetch_all(&state.pool)
        .await?;

    Ok(Json(
        rows.into_iter()
            .map(
                |(id, slug, title, fname, goal, raised, reserved, st, created)| {
                    serde_json::json!({
                        "id": id, "slug": slug, "title": title, "fighter_name": fname,
                        "goal_paise": goal, "verified_raised_paise": raised,
                        "active_reserved_paise": reserved, "state": st, "created_at": created,
                    })
                },
            )
            .collect(),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateCampaignRequest {
    pub fighter_id: Uuid,
    pub equipment_category_slug: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub required_quantity: i32,
    pub goal_paise: i64,
    pub estimated_procurement_paise: i64,
}

pub async fn create_campaign(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateCampaignRequest>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::CampaignsWrite).await?;
    validate_slug(&req.slug)?;
    let _ = Paise::from_positive(req.goal_paise)?;
    let _ = Paise::from_positive(req.estimated_procurement_paise)?;
    if !(1..=50).contains(&req.required_quantity) {
        return Err(
            DomainError::Validation("Quantity must be between 1 and 50.".to_string()).into(),
        );
    }

    let category_id: Uuid = sqlx::query_scalar(
        "SELECT id FROM equipment_categories WHERE slug = $1 AND is_active = TRUE",
    )
    .bind(&req.equipment_category_slug)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| DomainError::Validation("Invalid equipment category.".to_string()))?;

    let mut tx = state.pool.begin().await?;
    let (id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO campaigns
            (fighter_id, equipment_category_id, slug, title, description, required_quantity,
             goal_paise, estimated_procurement_paise, currency, state, created_by, updated_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'INR','DRAFT',$9,$9)
        RETURNING id
        "#,
    )
    .bind(req.fighter_id)
    .bind(category_id)
    .bind(&req.slug)
    .bind(req.title.trim())
    .bind(req.description.trim())
    .bind(req.required_quantity)
    .bind(req.goal_paise)
    .bind(req.estimated_procurement_paise)
    .bind(p.user_id)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO campaign_state_events (campaign_id, from_state, to_state, actor_id, reason, request_id) VALUES ($1, NULL, 'DRAFT', $2, 'Initial draft created', $3)",
    )
    .bind(id)
    .bind(p.user_id)
    .bind(request_id_from_headers(&headers))
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({ "id": id, "state": "DRAFT" })),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CampaignTransitionRequest {
    pub target_state: String,
    pub reason: String,
    pub evidence_ref: Option<String>,
}

pub async fn transition_campaign(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(campaign_id): Path<Uuid>,
    Json(req): Json<CampaignTransitionRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::CampaignsTransition).await?;
    let target: CampaignState = req.target_state.parse()?;

    let mut tx = state.pool.begin().await?;
    let row = sqlx::query_as::<_, (String, i64, i64, String, bool)>(
        r#"
        SELECT c.state, c.goal_paise, c.verified_raised_paise, f.status, f.verification_badge
        FROM campaigns c JOIN fighters f ON f.id = c.fighter_id
        WHERE c.id = $1 FOR UPDATE OF c
        "#,
    )
    .bind(campaign_id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((cur_str, goal, raised, fstatus, fbadge)) = row else {
        return Err(DomainError::NotFound.into());
    };
    let current: CampaignState = cur_str.parse()?;

    let has_po: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM purchase_orders WHERE campaign_id = $1 AND status IN ('approved', 'ordered', 'invoiced', 'closed'))",
    )
    .bind(campaign_id)
    .fetch_one(&mut *tx)
    .await?;
    let has_ship: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM shipments s JOIN purchase_orders po ON po.id = s.purchase_order_id WHERE po.campaign_id = $1)",
    )
    .bind(campaign_id)
    .fetch_one(&mut *tx)
    .await?;
    let has_delivery: bool =
        sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM delivery_proofs WHERE campaign_id = $1)")
            .bind(campaign_id)
            .fetch_one(&mut *tx)
            .await?;

    let ctx = TransitionContext {
        fighter_is_published_and_verified: fstatus == "published" && fbadge,
        verified_raised: Paise::from_non_negative(raised)?,
        goal: Paise::from_positive(goal)?,
        has_approved_purchase_order: has_po,
        has_shipment_record: has_ship,
        has_delivery_confirmation: has_delivery,
        has_reason: !req.reason.trim().is_empty(),
        // Administrators can NEVER manually jump to FUNDED without verified payment capture!
        triggered_by_verified_payment: false,
    };

    current.validate_transition(target, &ctx)?;

    sqlx::query(
        r#"
        UPDATE campaigns
        SET state = $1,
            published_at = CASE WHEN $1 = 'PUBLISHED' AND published_at IS NULL THEN now() ELSE published_at END,
            completed_at = CASE WHEN $1 = 'COMPLETED' AND completed_at IS NULL THEN now() ELSE completed_at END,
            updated_by = $2
        WHERE id = $3
        "#,
    )
    .bind(target.as_str())
    .bind(p.user_id)
    .bind(campaign_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO campaign_state_events (campaign_id, from_state, to_state, actor_id, reason, evidence_ref, request_id) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    )
    .bind(campaign_id)
    .bind(current.as_str())
    .bind(target.as_str())
    .bind(p.user_id)
    .bind(req.reason.trim())
    .bind(&req.evidence_ref)
    .bind(request_id_from_headers(&headers))
    .execute(&mut *tx)
    .await?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "campaign.state_transition",
        "campaign",
        Some(&campaign_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "from": current.as_str(), "to": target.as_str() }),
    )
    .await?;

    tx.commit().await?;
    Ok(Json(serde_json::json!({ "state": target.as_str() })))
}

// ============================================================================
// FINANCE: DONATIONS, LEDGER, REFUNDS (DUAL CONTROL), RECONCILIATION, CSV
// ============================================================================

pub async fn list_donations_admin(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    let p = require_admin(&state, &headers, Permission::DonationsReadAdmin).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;
    let rows: Vec<(
        Uuid,
        String,
        String,
        String,
        i64,
        i64,
        String,
        bool,
        DateTime<Utc>,
    )> = sqlx::query_as(
        r#"
            SELECT d.id, d.reference_code, c.title, d.donor_name, d.amount_paise,
                   d.actual_fee_paise, d.status, d.is_guest, d.created_at
            FROM donations d
            JOIN campaigns c ON c.id = d.campaign_id
            ORDER BY d.created_at DESC
            LIMIT 200
            "#,
    )
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;

    Ok(Json(
        rows.into_iter()
            .map(|(id, rc, ct, dn, amt, fee, st, g, ts)| {
                serde_json::json!({
                    "id": id, "reference_code": rc, "campaign_title": ct, "donor_name": dn,
                    "amount_paise": amt, "actual_fee_paise": fee, "status": st,
                    "is_guest": g, "created_at": ts,
                })
            })
            .collect(),
    ))
}

pub async fn list_ledger_accounts(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::LedgerRead).await?;
    let rows: Vec<(Uuid, String, String, String, String, bool, i64, i64)> = sqlx::query_as(
        r#"
        SELECT a.id, a.code, a.name, a.account_type, a.normal_balance, a.is_restricted,
               COALESCE(SUM(e.debit_paise), 0)::bigint, COALESCE(SUM(e.credit_paise), 0)::bigint
        FROM ledger_accounts a
        LEFT JOIN ledger_entries e ON e.account_id = a.id
        GROUP BY a.id
        ORDER BY a.code ASC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(
        rows.into_iter()
            .map(|(id, code, name, atype, nb, restr, deb, cred)| {
                let balance = if nb == "debit" {
                    deb - cred
                } else {
                    cred - deb
                };
                serde_json::json!({
                    "id": id, "code": code, "name": name, "account_type": atype,
                    "normal_balance": nb, "is_restricted": restr,
                    "debits_paise": deb, "credits_paise": cred, "balance_paise": balance,
                })
            })
            .collect(),
    ))
}

/// Formula-injection-neutralized CSV export of the ledger.
pub async fn export_ledger_csv(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<impl IntoResponse> {
    require_admin(&state, &headers, Permission::ReportsExport).await?;
    let rows: Vec<(
        String,
        DateTime<Utc>,
        String,
        String,
        String,
        i64,
        i64,
        Option<String>,
    )> = sqlx::query_as(
        r#"
            SELECT lt.tx_number, lt.posted_at, lt.tx_type, la.code, lt.description,
                   le.debit_paise, le.credit_paise, le.memo
            FROM ledger_entries le
            JOIN ledger_transactions lt ON lt.id = le.transaction_id
            JOIN ledger_accounts la ON la.id = le.account_id
            ORDER BY lt.posted_at DESC, la.code ASC
            LIMIT 5000
            "#,
    )
    .fetch_all(&state.pool)
    .await?;

    let mut csv = String::from(
        "tx_number,posted_at,tx_type,account_code,description,debit_paise,credit_paise,memo\n",
    );
    for (num, posted, tx_type, acc, desc, d, c, memo) in rows {
        let cols = [
            csv_safe_cell(&num),
            csv_safe_cell(&posted.to_rfc3339()),
            csv_safe_cell(&tx_type),
            csv_safe_cell(&acc),
            csv_safe_cell(&desc),
            d.to_string(),
            c.to_string(),
            csv_safe_cell(memo.as_deref().unwrap_or("")),
        ];
        csv.push_str(&cols.join(","));
        csv.push('\n');
    }

    let mut h = HeaderMap::new();
    h.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/csv; charset=utf-8"),
    );
    h.insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_static("attachment; filename=\"ledger-report.csv\""),
    );
    Ok((StatusCode::OK, h, csv))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RequestRefundBody {
    pub donation_id: Uuid,
    pub amount_paise: i64,
    pub reason: String,
}

pub async fn request_refund(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<RequestRefundBody>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::RefundsRequest).await?;
    let amt = Paise::from_positive(req.amount_paise)?;
    if req.reason.trim().len() < 5 {
        return Err(
            DomainError::Validation("Refund reason must be descriptive.".to_string()).into(),
        );
    }

    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;
    let d_row: Option<(i64, i64, String)> = sqlx::query_as(
        "SELECT amount_paise, refunded_paise, status FROM donations WHERE id = $1 FOR UPDATE",
    )
    .bind(req.donation_id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((d_amt, already_ref, d_status)) = d_row else {
        return Err(DomainError::NotFound.into());
    };
    if !matches!(
        d_status.as_str(),
        "succeeded" | "partially_refunded" | "reconciliation_required" | "disputed"
    ) {
        return Err(
            DomainError::Conflict("Donation is not eligible for refund.".to_string()).into(),
        );
    }
    if already_ref.saturating_add(amt.as_i64()) > d_amt {
        return Err(DomainError::Validation(
            "Refund amount exceeds refundable balance.".to_string(),
        )
        .into());
    }

    let (refund_id,): (Uuid,) = sqlx::query_as(
        "INSERT INTO refunds (donation_id, amount_paise, currency, reason, status, requested_by) VALUES ($1,$2,'INR',$3,'pending_approval',$4) RETURNING id",
    )
    .bind(req.donation_id)
    .bind(amt.as_i64())
    .bind(req.reason.trim())
    .bind(p.user_id)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO financial_approvals (action_type, resource_type, resource_id, amount_paise, status, requested_by, justification) VALUES ('refund', 'refund', $1, $2, 'pending', $3, $4)",
    )
    .bind(refund_id)
    .bind(amt.as_i64())
    .bind(p.user_id)
    .bind(req.reason.trim())
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({ "id": refund_id, "status": "pending_approval" })),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DualControlDecision {
    pub approve: bool,
    pub decision_notes: String,
}

/// Strictly enforces dual control: requester CANNOT self-approve (Rust + DB CHECK constraint).
pub async fn decide_refund(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(refund_id): Path<Uuid>,
    Json(req): Json<DualControlDecision>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::RefundsApprove).await?;
    let mut tx = state.pool.begin().await?;
    set_rls_context(&mut tx, Some(p.user_id), true, None).await?;

    let row = sqlx::query_as::<_, (Uuid, i64, String, Uuid, Uuid, i64, i64)>(
        r#"
        SELECT r.donation_id, r.amount_paise, r.status, r.requested_by, d.campaign_id, d.amount_paise, d.refunded_paise
        FROM refunds r JOIN donations d ON d.id = r.donation_id
        WHERE r.id = $1 FOR UPDATE OF r, d
        "#,
    )
    .bind(refund_id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((donation_id, ref_amt, status, requested_by, campaign_id, d_amt, already_ref)) = row
    else {
        return Err(DomainError::NotFound.into());
    };
    if status != "pending_approval" {
        return Err(DomainError::Conflict("Refund is not awaiting approval.".to_string()).into());
    }
    can_approve_dual_control(requested_by, p.user_id)?;

    if !req.approve {
        sqlx::query("UPDATE refunds SET status = 'rejected', approved_by = $2 WHERE id = $1")
            .bind(refund_id)
            .bind(p.user_id)
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        return Ok(Json(serde_json::json!({ "status": "rejected" })));
    }

    let new_ref_total = already_ref.saturating_add(ref_amt);
    let new_d_status = if new_ref_total >= d_amt {
        "refunded"
    } else {
        "partially_refunded"
    };
    sqlx::query("UPDATE refunds SET status = 'processed', approved_by = $2 WHERE id = $1")
        .bind(refund_id)
        .bind(p.user_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE donations SET refunded_paise = $2, status = $3 WHERE id = $1")
        .bind(donation_id)
        .bind(new_ref_total)
        .bind(new_d_status)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE campaigns SET refunded_paise = refunded_paise + $1, verified_raised_paise = GREATEST(0, verified_raised_paise - $1) WHERE id = $2")
        .bind(ref_amt)
        .bind(campaign_id)
        .execute(&mut *tx)
        .await?;

    let balanced = BalancedTransaction::refund_processed(
        campaign_id,
        Paise::from_positive(ref_amt)?,
        &format!("Approved refund {refund_id}"),
    )?;
    post_balanced_transaction(
        &mut tx,
        LedgerPostingMeta {
            idempotency_key: &format!("refund_processed:{refund_id}"),
            tx_type: "refund_issued",
            description: &format!("Refund processed ({})", req.decision_notes.trim()),
            reference_type: "refund",
            reference_id: Some(refund_id),
            campaign_id: Some(campaign_id),
            reverses_tx_id: None,
            posted_by: Some(p.user_id),
        },
        &balanced,
    )
    .await?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "refund.approved_processed",
        "refund",
        Some(&refund_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "amount_paise": ref_amt }),
    )
    .await?;

    tx.commit().await?;
    Ok(Json(serde_json::json!({ "status": "processed" })))
}

pub async fn list_refunds(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::DonationsReadAdmin).await?;
    let rows: Vec<(Uuid, Uuid, i64, String, String, Uuid, Option<Uuid>, DateTime<Utc>)> =
        sqlx::query_as("SELECT id, donation_id, amount_paise, reason, status, requested_by, approved_by, created_at FROM refunds ORDER BY created_at DESC LIMIT 100")
            .fetch_all(&state.pool)
            .await?;
    Ok(Json(
        rows.into_iter()
            .map(|(id, did, amt, reason, st, req_by, app_by, ts)| {
                serde_json::json!({
                    "id": id, "donation_id": did, "amount_paise": amt, "reason": reason,
                    "status": st, "requested_by": req_by, "approved_by": app_by, "created_at": ts
                })
            })
            .collect(),
    ))
}

pub async fn list_reconciliation(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::LedgerRead).await?;
    let rows: Vec<(Uuid, String, String, Option<Uuid>, i64, i64, i64, String, String, DateTime<Utc>)> =
        sqlx::query_as("SELECT id, scope, reference_type, reference_id, expected_paise, actual_paise, discrepancy_paise, status, notes, created_at FROM reconciliation_records ORDER BY created_at DESC LIMIT 100")
            .fetch_all(&state.pool)
            .await?;
    Ok(Json(
        rows.into_iter()
            .map(|(id, sc, rt, rid, exp, act, disc, st, notes, ts)| {
                serde_json::json!({
                    "id": id, "scope": sc, "reference_type": rt, "reference_id": rid,
                    "expected_paise": exp, "actual_paise": act, "discrepancy_paise": disc,
                    "status": st, "notes": notes, "created_at": ts
                })
            })
            .collect(),
    ))
}

// ============================================================================
// PROCUREMENT, VENDORS, SHIPMENTS, DELIVERY PROOF
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateVendorRequest {
    pub name: String,
    pub gstin_redacted: Option<String>,
    pub contact_name: String,
    pub contact_email: String,
    pub contact_phone: Option<String>,
    pub city: String,
    pub state: String,
}

pub async fn create_vendor(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateVendorRequest>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::VendorsManage).await?;
    let (id,): (Uuid,) = sqlx::query_as(
        "INSERT INTO vendors (name, gstin_redacted, contact_name, contact_email, contact_phone, city, state, is_verified, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,$8) RETURNING id",
    )
    .bind(req.name.trim())
    .bind(&req.gstin_redacted)
    .bind(req.contact_name.trim())
    .bind(req.contact_email.trim())
    .bind(&req.contact_phone)
    .bind(req.city.trim())
    .bind(req.state.trim())
    .bind(p.user_id)
    .fetch_one(&state.pool)
    .await?;
    Ok((StatusCode::CREATED, Json(serde_json::json!({ "id": id }))))
}

pub async fn list_vendors(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::CampaignsReadAdmin).await?;
    let rows: Vec<(Uuid, String, String, String, bool)> =
        sqlx::query_as("SELECT id, name, city, state, is_verified FROM vendors ORDER BY name ASC")
            .fetch_all(&state.pool)
            .await?;
    Ok(Json(
        rows.into_iter()
            .map(|(id, name, city, st, ver)| {
                serde_json::json!({ "id": id, "name": name, "city": city, "state": st, "is_verified": ver })
            })
            .collect(),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreatePurchaseOrderRequest {
    pub campaign_id: Uuid,
    pub vendor_id: Uuid,
    pub equipment_total_paise: i64,
    pub delivery_paise: i64,
    pub tax_paise: i64,
    pub item_description: String,
    pub quantity: i32,
}

pub async fn create_purchase_order(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreatePurchaseOrderRequest>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::ProcurementWrite).await?;
    let eq = Paise::from_positive(req.equipment_total_paise)?;
    let del = Paise::from_non_negative(req.delivery_paise)?;
    let tax = Paise::from_non_negative(req.tax_paise)?;
    let total = eq.checked_add(del)?.checked_add(tax)?;
    if req.quantity <= 0 {
        return Err(DomainError::Validation("Quantity must be positive.".to_string()).into());
    }

    let po_number = generate_reference_code("PO");
    let mut tx = state.pool.begin().await?;
    let (po_id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO purchase_orders
            (po_number, campaign_id, vendor_id, equipment_total_paise, delivery_paise, tax_paise, total_paise, currency, status, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'INR','pending_approval',$8)
        RETURNING id
        "#,
    )
    .bind(&po_number)
    .bind(req.campaign_id)
    .bind(req.vendor_id)
    .bind(eq.as_i64())
    .bind(del.as_i64())
    .bind(tax.as_i64())
    .bind(total.as_i64())
    .bind(p.user_id)
    .fetch_one(&mut *tx)
    .await?;

    // Check line math precisely; record single equipment line if evenly divisible, else qty=1 lump line.
    let (line_qty, unit_price) = if eq.as_i64() % (req.quantity as i64) == 0 {
        (req.quantity, eq.as_i64() / (req.quantity as i64))
    } else {
        (1, eq.as_i64())
    };
    sqlx::query(
        "INSERT INTO purchase_items (purchase_order_id, description, quantity, unit_price_paise, line_total_paise) VALUES ($1,$2,$3,$4,$5)",
    )
    .bind(po_id)
    .bind(req.item_description.trim())
    .bind(line_qty)
    .bind(unit_price)
    .bind(eq.as_i64())
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(
            serde_json::json!({ "id": po_id, "po_number": po_number, "status": "pending_approval" }),
        ),
    ))
}

/// Dual-control PO approval that posts a balanced equipment_purchase ledger transaction.
pub async fn approve_purchase_order(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(po_id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::ProcurementApprove).await?;
    let mut tx = state.pool.begin().await?;
    let row = sqlx::query_as::<_, (String, Uuid, i64, i64, i64, String, Uuid)>(
        "SELECT po_number, campaign_id, equipment_total_paise, delivery_paise, tax_paise, status, created_by FROM purchase_orders WHERE id = $1 FOR UPDATE",
    )
    .bind(po_id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((po_num, campaign_id, eq_i64, del_i64, tax_i64, status, created_by)) = row else {
        return Err(DomainError::NotFound.into());
    };
    if status != "pending_approval" {
        return Err(
            DomainError::Conflict("Purchase order is not awaiting approval.".to_string()).into(),
        );
    }
    can_approve_dual_control(created_by, p.user_id)?;

    sqlx::query("UPDATE purchase_orders SET status = 'approved', approved_by = $2, ordered_at = now() WHERE id = $1")
        .bind(po_id)
        .bind(p.user_id)
        .execute(&mut *tx)
        .await?;

    let equip_with_tax = Paise::from_positive(eq_i64.saturating_add(tax_i64))?;
    let del = Paise::from_non_negative(del_i64)?;
    let balanced = BalancedTransaction::equipment_purchase(
        campaign_id,
        equip_with_tax,
        del,
        &format!("Approved PO {po_num}"),
    )?;
    post_balanced_transaction(
        &mut tx,
        LedgerPostingMeta {
            idempotency_key: &format!("po_approved:{po_id}"),
            tx_type: "equipment_purchase",
            description: &format!("Equipment procurement PO {po_num}"),
            reference_type: "purchase_order",
            reference_id: Some(po_id),
            campaign_id: Some(campaign_id),
            reverses_tx_id: None,
            posted_by: Some(p.user_id),
        },
        &balanced,
    )
    .await?;

    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "procurement.po_approved",
        "purchase_order",
        Some(&po_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "po_number": po_num }),
    )
    .await?;

    tx.commit().await?;
    Ok(Json(serde_json::json!({ "status": "approved" })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateDeliveryProofRequest {
    pub campaign_id: Uuid,
    pub shipment_id: Option<Uuid>,
    pub condition_notes: String,
    pub public_summary: String,
    pub is_public: bool,
}

pub async fn create_delivery_proof(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateDeliveryProofRequest>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::DeliveryConfirm).await?;
    let (id,): (Uuid,) = sqlx::query_as(
        "INSERT INTO delivery_proofs (campaign_id, shipment_id, condition_notes, public_summary, confirmed_by, is_public) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    )
    .bind(req.campaign_id)
    .bind(req.shipment_id)
    .bind(req.condition_notes.trim())
    .bind(req.public_summary.trim())
    .bind(p.user_id)
    .bind(req.is_public)
    .fetch_one(&state.pool)
    .await?;
    Ok((StatusCode::CREATED, Json(serde_json::json!({ "id": id }))))
}

// ============================================================================
// ADVERTISING CONFIGURATION & SEPARATE REVENUE ACCOUNTING
// ============================================================================

pub async fn get_ads_admin(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&state, &headers, Permission::AdsManage).await?;
    let providers: Vec<(Uuid, String, String, bool, bool, Option<String>, bool, String)> =
        sqlx::query_as("SELECT id, code, display_name, is_supported, is_enabled, publisher_id, require_consent, approval_status FROM ad_providers ORDER BY code")
            .fetch_all(&state.pool)
            .await?;
    let placements: Vec<(Uuid, String, Vec<String>, Option<String>, bool, bool, bool, i32)> =
        sqlx::query_as("SELECT id, placement_key, page_allowlist, ad_slot_id, show_desktop, show_mobile, is_enabled, reserved_height_px FROM ad_placements ORDER BY placement_key")
            .fetch_all(&state.pool)
            .await?;
    Ok(Json(serde_json::json!({
        "providers": providers.into_iter().map(|(id, code, dn, sup, en, pub_id, consent, appr)| serde_json::json!({
            "id": id, "code": code, "display_name": dn, "is_supported": sup, "is_enabled": en,
            "publisher_id": pub_id, "require_consent": consent, "approval_status": appr
        })).collect::<Vec<_>>(),
        "placements": placements.into_iter().map(|(id, key, pages, slot, d, m, en, h)| serde_json::json!({
            "id": id, "placement_key": key, "page_allowlist": pages, "ad_slot_id": slot,
            "show_desktop": d, "show_mobile": m, "is_enabled": en, "reserved_height_px": h
        })).collect::<Vec<_>>(),
    })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateAdProviderRequest {
    pub is_enabled: bool,
    pub publisher_id: Option<String>,
    pub approval_status: String,
    pub require_consent: bool,
}

pub async fn update_ad_provider(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(code): Path<String>,
    Json(req): Json<UpdateAdProviderRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::AdsManage).await?;
    if !matches!(
        req.approval_status.as_str(),
        "not_approved" | "pending_review" | "approved" | "suspended"
    ) {
        return Err(DomainError::Validation("Invalid approval status.".to_string()).into());
    }
    if let Some(ref pub_id) = req.publisher_id {
        if code == "google_adsense" {
            validate_ad_publisher_id(pub_id)?;
        }
    }
    if code == "meta_future" && req.is_enabled {
        return Err(DomainError::ComplianceBlocked(
            "Meta Audience Network is not supported for ordinary website display advertising."
                .to_string(),
        )
        .into());
    }
    if req.is_enabled && req.approval_status != "approved" {
        return Err(DomainError::ComplianceBlocked(
            "Cannot enable an ad provider before approval_status is 'approved'.".to_string(),
        )
        .into());
    }

    sqlx::query("UPDATE ad_providers SET is_enabled=$1, publisher_id=$2, approval_status=$3, require_consent=$4, updated_by=$5, updated_at=now() WHERE code=$6")
        .bind(req.is_enabled)
        .bind(&req.publisher_id)
        .bind(&req.approval_status)
        .bind(req.require_consent)
        .bind(p.user_id)
        .bind(&code)
        .execute(&state.pool)
        .await?;

    Ok(Json(serde_json::json!({ "updated": true, "code": code })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateAdPlacementRequest {
    pub ad_slot_id: Option<String>,
    pub page_allowlist: Vec<String>,
    pub show_desktop: bool,
    pub show_mobile: bool,
    pub is_enabled: bool,
}

pub async fn update_ad_placement(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(placement_key): Path<String>,
    Json(req): Json<UpdateAdPlacementRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::AdsManage).await?;
    if let Some(ref slot) = req.ad_slot_id {
        validate_ad_slot_id(slot)?;
    }
    // Enforce allowlist — prevent placing ads on checkout, auth, donor, or admin routes!
    for page in &req.page_allowlist {
        if !ALLOWED_AD_PAGES.contains(&page.as_str()) {
            return Err(DomainError::Validation(format!(
                "Page '{page}' is not permitted for advertisements."
            ))
            .into());
        }
    }
    sqlx::query("UPDATE ad_placements SET ad_slot_id=$1, page_allowlist=$2, show_desktop=$3, show_mobile=$4, is_enabled=$5, updated_by=$6, updated_at=now() WHERE placement_key=$7")
        .bind(&req.ad_slot_id)
        .bind(&req.page_allowlist)
        .bind(req.show_desktop)
        .bind(req.show_mobile)
        .bind(req.is_enabled)
        .bind(p.user_id)
        .bind(&placement_key)
        .execute(&state.pool)
        .await?;

    Ok(Json(
        serde_json::json!({ "updated": true, "placement_key": placement_key }),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RecordAdRevenueRequest {
    pub provider_code: String,
    pub period_start: NaiveDate,
    pub period_end: NaiveDate,
    pub amount_paise: i64,
    pub status: String,
    pub reference_note: String,
}

/// Records advertising revenue strictly into 4200-AD_REVENUE (never into donations!).
pub async fn record_ad_revenue(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<RecordAdRevenueRequest>,
) -> ApiResult<impl IntoResponse> {
    let p = require_admin(&state, &headers, Permission::AdsRevenueWrite).await?;
    let amt = Paise::from_positive(req.amount_paise)?;
    if !matches!(
        req.status.as_str(),
        "estimated" | "accrued" | "received" | "adjusted"
    ) {
        return Err(DomainError::Validation("Invalid ad revenue status.".to_string()).into());
    }

    let mut tx = state.pool.begin().await?;
    let provider_id: Uuid = sqlx::query_scalar("SELECT id FROM ad_providers WHERE code = $1")
        .bind(&req.provider_code)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| DomainError::Validation("Unknown ad provider.".to_string()))?;

    let ledger_tx_id = if req.status == "received" {
        let balanced = BalancedTransaction::ad_revenue_received(amt, req.reference_note.trim())?;
        Some(
            post_balanced_transaction(
                &mut tx,
                LedgerPostingMeta {
                    idempotency_key: &format!(
                        "ad_rev:{}:{}:{}",
                        req.provider_code,
                        req.period_start,
                        Uuid::new_v4()
                    ),
                    tx_type: "ad_revenue_received",
                    description: req.reference_note.trim(),
                    reference_type: "ad_revenue",
                    reference_id: None,
                    campaign_id: None,
                    reverses_tx_id: None,
                    posted_by: Some(p.user_id),
                },
                &balanced,
            )
            .await?,
        )
    } else if req.status == "accrued" {
        let balanced = BalancedTransaction::new(vec![
            LedgerLine::debit(
                LedgerAccountCode::AdReceivables,
                amt,
                None,
                req.reference_note.trim(),
            )?,
            LedgerLine::credit(
                LedgerAccountCode::AdRevenue,
                amt,
                None,
                req.reference_note.trim(),
            )?,
        ])?;
        Some(
            post_balanced_transaction(
                &mut tx,
                LedgerPostingMeta {
                    idempotency_key: &format!(
                        "ad_accrued:{}:{}:{}",
                        req.provider_code,
                        req.period_start,
                        Uuid::new_v4()
                    ),
                    tx_type: "ad_revenue_accrued",
                    description: req.reference_note.trim(),
                    reference_type: "ad_revenue",
                    reference_id: None,
                    campaign_id: None,
                    reverses_tx_id: None,
                    posted_by: Some(p.user_id),
                },
                &balanced,
            )
            .await?,
        )
    } else {
        None
    };

    let (id,): (Uuid,) = sqlx::query_as(
        "INSERT INTO ad_revenue_records (provider_id, period_start, period_end, amount_paise, currency, status, reference_note, ledger_tx_id, recorded_by) VALUES ($1,$2,$3,$4,'INR',$5,$6,$7,$8) RETURNING id",
    )
    .bind(provider_id)
    .bind(req.period_start)
    .bind(req.period_end)
    .bind(amt.as_i64())
    .bind(&req.status)
    .bind(req.reference_note.trim())
    .bind(ledger_tx_id)
    .bind(p.user_id)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({ "id": id, "ledger_tx_id": ledger_tx_id })),
    ))
}

// ============================================================================
// GOVERNANCE: AUDIT LOGS, SECURITY EVENTS, STAFF & SETTINGS (REAUTH REQUIRED)
// ============================================================================

pub async fn list_audit_logs(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::AuditRead).await?;
    let rows: Vec<(Uuid, Option<Uuid>, Option<String>, String, String, Option<String>, String, serde_json::Value, DateTime<Utc>)> =
        sqlx::query_as("SELECT id, actor_id, actor_role, action, resource_type, resource_id, result, metadata_redacted, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 200")
            .fetch_all(&state.pool)
            .await?;
    Ok(Json(
        rows.into_iter()
            .map(|(id, aid, arole, act, rt, rid, res, meta, ts)| {
                serde_json::json!({
                    "id": id, "actor_id": aid, "actor_role": arole, "action": act,
                    "resource_type": rt, "resource_id": rid, "result": res,
                    "metadata": meta, "created_at": ts
                })
            })
            .collect(),
    ))
}

pub async fn list_security_events(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::AuditRead).await?;
    let rows: Vec<(Uuid, String, String, Option<Uuid>, serde_json::Value, DateTime<Utc>)> =
        sqlx::query_as("SELECT id, severity, event_type, user_id, details_redacted, created_at FROM security_events ORDER BY created_at DESC LIMIT 200")
            .fetch_all(&state.pool)
            .await?;
    Ok(Json(
        rows.into_iter()
            .map(|(id, sev, et, uid, det, ts)| {
                serde_json::json!({
                    "id": id, "severity": sev, "event_type": et,
                    "user_id": uid, "details": det, "created_at": ts
                })
            })
            .collect(),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AssignRoleRequest {
    pub role_code: String,
}

pub async fn assign_staff_role(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(target_user_id): Path<Uuid>,
    Json(req): Json<AssignRoleRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    let p = require_admin(&state, &headers, Permission::StaffManage).await?;
    p.require_reauth(state.config.reauth_window_minutes)?;
    let Some(role) = Role::parse_code(&req.role_code) else {
        return Err(DomainError::Validation("Unknown role code.".to_string()).into());
    };

    let mut tx = state.pool.begin().await?;
    let role_id: Uuid = sqlx::query_scalar("SELECT id FROM roles WHERE code = $1")
        .bind(role.as_str())
        .fetch_one(&mut *tx)
        .await?;
    sqlx::query("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING")
        .bind(target_user_id)
        .bind(role_id)
        .bind(p.user_id)
        .execute(&mut *tx)
        .await?;
    if role.is_staff() {
        sqlx::query("UPDATE users SET is_staff = TRUE WHERE id = $1")
            .bind(target_user_id)
            .execute(&mut *tx)
            .await?;
    }
    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "staff.role_assigned",
        "user",
        Some(&target_user_id.to_string()),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "role": role.as_str() }),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(serde_json::json!({ "assigned": role.as_str() })))
}

pub async fn get_settings_admin(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<Json<Vec<serde_json::Value>>> {
    require_admin(&state, &headers, Permission::SettingsManage).await?;
    let rows: Vec<(String, serde_json::Value, String, DateTime<Utc>)> = sqlx::query_as(
        "SELECT key, value, description, updated_at FROM platform_settings ORDER BY key",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(
        rows.into_iter()
            .map(|(k, v, d, ts)| serde_json::json!({ "key": k, "value": v, "description": d, "updated_at": ts }))
            .collect(),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateSettingRequest {
    pub value: serde_json::Value,
}

fn normalize_announcements(raw: &serde_json::Value) -> Result<serde_json::Value, DomainError> {
    let items = raw.as_array().ok_or_else(|| {
        DomainError::Validation("Announcements must be a JSON array.".to_string())
    })?;
    if items.len() > 50 {
        return Err(DomainError::Validation(
            "A maximum of 50 announcements may be stored.".to_string(),
        ));
    }

    let mut seen_ids = std::collections::HashSet::new();
    let mut parsed: Vec<(bool, DateTime<Utc>, serde_json::Value)> = Vec::with_capacity(items.len());

    for item in items {
        let obj = item.as_object().ok_or_else(|| {
            DomainError::Validation("Each announcement must be an object.".to_string())
        })?;

        for k in obj.keys() {
            if !matches!(
                k.as_str(),
                "id" | "title" | "body" | "category" | "is_pinned" | "published_at"
            ) {
                return Err(DomainError::Validation(format!(
                    "Unexpected announcement field: {k}"
                )));
            }
        }

        let id = obj
            .get("id")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .ok_or_else(|| DomainError::Validation("Announcement id is required.".to_string()))?;
        if id.is_empty()
            || id.len() > 80
            || !id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err(DomainError::Validation(
                "Announcement id must use letters, digits, hyphens, or underscores only."
                    .to_string(),
            ));
        }
        if !seen_ids.insert(id.to_string()) {
            return Err(DomainError::Validation(
                "Duplicate announcement id is not allowed.".to_string(),
            ));
        }

        let title = obj
            .get("title")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .ok_or_else(|| {
                DomainError::Validation("Announcement title is required.".to_string())
            })?;
        if title.is_empty()
            || title.chars().count() > 140
            || title
                .chars()
                .any(|c| c == '<' || c == '>' || c.is_control())
        {
            return Err(DomainError::Validation(
                "Announcement title must be 1–140 plain-text characters.".to_string(),
            ));
        }

        let body = obj
            .get("body")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .ok_or_else(|| DomainError::Validation("Announcement body is required.".to_string()))?;
        if body.is_empty()
            || body.chars().count() > 1200
            || body
                .chars()
                .any(|c| c == '<' || c == '>' || (c.is_control() && c != '\n' && c != '\r'))
        {
            return Err(DomainError::Validation(
                "Announcement body must be 1–1200 plain-text characters.".to_string(),
            ));
        }

        let category = obj
            .get("category")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .unwrap_or("Announcement");
        if !matches!(
            category,
            "Announcement" | "Equipment Drive" | "Delivery Update" | "Safety Notice" | "Platform"
        ) {
            return Err(DomainError::Validation(
                "Invalid announcement category.".to_string(),
            ));
        }

        let is_pinned = obj
            .get("is_pinned")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

        let published_raw = obj
            .get("published_at")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                DomainError::Validation(
                    "Announcement published_at timestamp is required.".to_string(),
                )
            })?;
        let published_dt = DateTime::parse_from_rfc3339(published_raw)
            .map_err(|_| {
                DomainError::Validation(
                    "Announcement published_at must be a valid ISO-8601 timestamp.".to_string(),
                )
            })?
            .with_timezone(&Utc);

        parsed.push((
            is_pinned,
            published_dt,
            serde_json::json!({
                "id": id,
                "title": title,
                "body": body,
                "category": category,
                "is_pinned": is_pinned,
                "published_at": published_dt.to_rfc3339(),
            }),
        ));
    }

    parsed.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| b.1.cmp(&a.1)));
    Ok(serde_json::Value::Array(
        parsed.into_iter().map(|(_, _, v)| v).collect(),
    ))
}

pub async fn update_setting_admin(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(key): Path<String>,
    Json(req): Json<UpdateSettingRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    if !matches!(
        key.as_str(),
        "brand" | "compliance" | "advertising" | "donation_policy" | "announcements"
    ) {
        return Err(DomainError::Validation("Unknown setting key.".to_string()).into());
    }
    let required_perm = if key == "announcements" {
        Permission::ContentManage
    } else {
        Permission::SettingsManage
    };
    let p = require_admin(&state, &headers, required_perm).await?;
    p.require_reauth(state.config.reauth_window_minutes)?;

    let (value_to_store, default_description) = if key == "announcements" {
        (
            normalize_announcements(&req.value)?,
            "Public announcements displayed in the edge note and /announcements page.",
        )
    } else {
        (req.value, "Platform configuration setting.")
    };

    let mut tx = state.pool.begin().await?;
    sqlx::query(
        r#"
        INSERT INTO platform_settings (key, value, description, updated_by, updated_at)
        VALUES ($1, $2, $3, $4, now())
        ON CONFLICT (key) DO UPDATE
            SET value = EXCLUDED.value,
                updated_by = EXCLUDED.updated_by,
                updated_at = now()
        "#,
    )
    .bind(&key)
    .bind(&value_to_store)
    .bind(default_description)
    .bind(p.user_id)
    .execute(&mut *tx)
    .await?;
    record_audit_log(
        &mut tx,
        Some(p.user_id),
        Some(p.primary_role_code()),
        "settings.updated",
        "platform_settings",
        Some(&key),
        request_id_from_headers(&headers).as_deref(),
        "success",
        None,
        serde_json::json!({ "key": key }),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(serde_json::json!({ "updated": true, "key": key })))
}
