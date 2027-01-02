use axum::{
    Json,
    extract::{Path, Query, State},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use fightfor_domain::{
    DomainError, Paise,
    validation::{
        is_ad_allowed_on_path, validate_pagination, validate_search_query, validate_slug,
    },
};

use crate::{error::ApiResult, state::AppState};

#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub database: &'static str,
    pub payments_mode: String,
    pub live_payments_enabled: bool,
}

pub async fn healthz() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok" }))
}

pub async fn readyz(State(state): State<AppState>) -> ApiResult<Json<HealthResponse>> {
    sqlx::query_scalar::<_, i32>("SELECT 1")
        .fetch_one(&state.pool)
        .await?;
    Ok(Json(HealthResponse {
        status: "ready",
        database: "ok",
        payments_mode: state.payment_provider.mode().to_string(),
        live_payments_enabled: state.config.live_payments_enabled,
    }))
}

#[derive(Debug, Serialize)]
pub struct PublicConfigResponse {
    pub brand_name: String,
    pub brand_tagline: String,
    pub support_email: String,
    pub domestic_only: bool,
    pub enabled_currencies: Vec<String>,
    pub international_donations_enabled: bool,
    pub live_payments_enabled: bool,
    pub payments_mode: String,
    pub min_donation_paise: i64,
    pub max_donation_paise: i64,
    pub legal_entity_name: String,
    pub legal_registration_number: String,
    pub tax_exemption_claim_enabled: bool,
    pub tax_exemption_label: String,
    pub fcra_authorized: bool,
    pub platform_commission_percent: i32,
    pub ads_global_enabled: bool,
    pub ads_global_kill_switch: bool,
}

pub async fn public_config(State(state): State<AppState>) -> ApiResult<Json<PublicConfigResponse>> {
    let settings: Vec<(String, serde_json::Value)> =
        sqlx::query_as("SELECT key, value FROM platform_settings WHERE key IN ('brand', 'compliance', 'advertising')")
            .fetch_all(&state.pool)
            .await?;

    let find = |k: &str| settings.iter().find(|(key, _)| key == k).map(|(_, v)| v);
    let brand = find("brand");
    let comp = find("compliance");
    let ads = find("advertising");

    let brand_name = brand
        .and_then(|v| v.get("name"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(&state.config.brand_name)
        .to_string();
    let brand_tagline = brand
        .and_then(|v| v.get("tagline"))
        .and_then(|v| v.as_str())
        .unwrap_or(&state.config.brand_tagline)
        .to_string();
    let support_email = brand
        .and_then(|v| v.get("supportEmail"))
        .and_then(|v| v.as_str())
        .unwrap_or(&state.config.support_email)
        .to_string();

    Ok(Json(PublicConfigResponse {
        brand_name,
        brand_tagline,
        support_email,
        domestic_only: true,
        enabled_currencies: vec!["INR".to_string()],
        international_donations_enabled: comp
            .and_then(|v| v.get("internationalDonationsEnabled"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false),
        live_payments_enabled: state.config.live_payments_enabled,
        payments_mode: state.payment_provider.mode().to_string(),
        min_donation_paise: state.config.min_donation_paise,
        max_donation_paise: state.config.max_donation_paise,
        legal_entity_name: comp
            .and_then(|v| v.get("legalEntityName"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        legal_registration_number: comp
            .and_then(|v| v.get("legalRegistrationNumber"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        tax_exemption_claim_enabled: comp
            .and_then(|v| v.get("taxExemptionClaimEnabled"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false),
        tax_exemption_label: comp
            .and_then(|v| v.get("taxExemptionLabel"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        fcra_authorized: comp
            .and_then(|v| v.get("fcraAuthorized"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false),
        platform_commission_percent: 0,
        ads_global_enabled: ads
            .and_then(|v| v.get("globalEnabled"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
            && state.config.ads_global_enabled,
        ads_global_kill_switch: ads
            .and_then(|v| v.get("globalKillSwitch"))
            .and_then(|v| v.as_bool())
            .unwrap_or(true)
            || state.config.ads_global_kill_switch,
    }))
}

#[derive(Debug, Serialize)]
pub struct ImpactStatsResponse {
    pub fighters_supported: i64,
    pub equipment_delivered: i64,
    pub verified_donations_count: i64,
    pub verified_donations_paise: i64,
    pub active_campaigns: i64,
    pub published_fighters: i64,
    pub currency: &'static str,
}

pub async fn impact_stats(State(state): State<AppState>) -> ApiResult<Json<ImpactStatsResponse>> {
    let fighters_supported: i64 = sqlx::query_scalar(
        "SELECT COUNT(DISTINCT c.fighter_id) FROM campaigns c WHERE c.verified_raised_paise > 0",
    )
    .fetch_one(&state.pool)
    .await?;
    let equipment_delivered: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM delivery_proofs WHERE is_public = TRUE")
            .fetch_one(&state.pool)
            .await?;
    let (verified_donations_count, verified_donations_paise): (i64, i64) = sqlx::query_as(
        "SELECT COUNT(*)::bigint, COALESCE(SUM(amount_paise), 0)::bigint FROM donations WHERE status IN ('succeeded', 'partially_refunded')",
    )
    .fetch_one(&state.pool)
    .await?;
    let active_campaigns: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM campaigns WHERE state IN ('PUBLISHED', 'FUNDING')",
    )
    .fetch_one(&state.pool)
    .await?;
    let published_fighters: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM fighters WHERE status = 'published'")
            .fetch_one(&state.pool)
            .await?;

    Ok(Json(ImpactStatsResponse {
        fighters_supported,
        equipment_delivered,
        verified_donations_count,
        verified_donations_paise,
        active_campaigns,
        published_fighters,
        currency: "INR",
    }))
}

#[derive(Debug, Serialize)]
pub struct TransparencyResponse {
    pub currency: &'static str,
    pub donations_received_paise: i64,
    pub equipment_expenditure_paise: i64,
    pub delivery_expenditure_paise: i64,
    pub payment_processing_charges_paise: i64,
    pub advertising_income_received_paise: i64,
    pub advertising_income_accrued_paise: i64,
    pub operating_expenses_paise: i64,
    pub refunds_paise: i64,
    pub remaining_restricted_funds_paise: i64,
    pub ledger_balanced: bool,
    pub total_debits_paise: i64,
    pub total_credits_paise: i64,
}

pub async fn transparency_report(
    State(state): State<AppState>,
) -> ApiResult<Json<TransparencyResponse>> {
    let rows: Vec<(String, i64, i64)> = sqlx::query_as(
        r#"
        SELECT a.code, COALESCE(SUM(e.debit_paise), 0)::bigint, COALESCE(SUM(e.credit_paise), 0)::bigint
        FROM ledger_accounts a
        LEFT JOIN ledger_entries e ON e.account_id = a.id
        GROUP BY a.code
        "#,
    )
    .fetch_all(&state.pool)
    .await?;

    let get_net = |code: &str, credit_normal: bool| -> i64 {
        rows.iter()
            .find(|(c, _, _)| c == code)
            .map(|(_, d, c)| if credit_normal { c - d } else { d - c })
            .unwrap_or(0)
            .max(0)
    };

    let donations_received = get_net("4000-DONATIONS_RESTRICTED", true);
    let equipment_exp = get_net("5000-EQUIPMENT_PROCUREMENT", false);
    let delivery_exp = get_net("5100-DELIVERY_EXPENSE", false);
    let payment_fees = get_net("5200-PAYMENT_FEES", false);
    let hosting_exp = get_net("5300-HOSTING_EXPENSE", false);
    let admin_exp = get_net("5400-ADMIN_EXPENSE", false);
    let refunds = get_net("5500-REFUND_CONTRA", false);
    let ad_income = get_net("4200-AD_REVENUE", true);

    let ad_accrued: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM ad_revenue_records WHERE status IN ('estimated', 'accrued')",
    )
    .fetch_one(&state.pool)
    .await?;

    let total_debits: i64 = rows.iter().map(|(_, d, _)| *d).sum();
    let total_credits: i64 = rows.iter().map(|(_, _, c)| *c).sum();

    let remaining_restricted = donations_received
        .saturating_sub(equipment_exp)
        .saturating_sub(delivery_exp)
        .saturating_sub(refunds)
        .max(0);

    Ok(Json(TransparencyResponse {
        currency: "INR",
        donations_received_paise: donations_received,
        equipment_expenditure_paise: equipment_exp,
        delivery_expenditure_paise: delivery_exp,
        payment_processing_charges_paise: payment_fees,
        advertising_income_received_paise: ad_income,
        advertising_income_accrued_paise: ad_accrued,
        operating_expenses_paise: hosting_exp.saturating_add(admin_exp),
        refunds_paise: refunds,
        remaining_restricted_funds_paise: remaining_restricted,
        ledger_balanced: total_debits == total_credits,
        total_debits_paise: total_debits,
        total_credits_paise: total_credits,
    }))
}

#[derive(Debug, Serialize)]
pub struct EquipmentCategoryDto {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub description: String,
    pub image_path: Option<String>,
    pub active_campaign_count: i64,
}

pub async fn equipment_categories(
    State(state): State<AppState>,
) -> ApiResult<Json<Vec<EquipmentCategoryDto>>> {
    let rows: Vec<(Uuid, String, String, String, Option<String>, i64)> = sqlx::query_as(
        r#"
        SELECT ec.id, ec.slug, ec.name, ec.description, ec.image_path,
               COUNT(c.id) FILTER (WHERE c.state IN ('PUBLISHED', 'FUNDING'))::bigint
        FROM equipment_categories ec
        LEFT JOIN campaigns c ON c.equipment_category_id = ec.id
        WHERE ec.is_active = TRUE
        GROUP BY ec.id
        ORDER BY ec.sort_order ASC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(
        rows.into_iter()
            .map(
                |(id, slug, name, description, image_path, active_campaign_count)| {
                    EquipmentCategoryDto {
                        id,
                        slug,
                        name,
                        description,
                        image_path,
                        active_campaign_count,
                    }
                },
            )
            .collect(),
    ))
}

#[derive(Debug, Deserialize)]
pub struct FighterQuery {
    pub q: Option<String>,
    pub state: Option<String>,
    pub category: Option<String>,
    pub equipment: Option<String>,
    pub funding_status: Option<String>,
    pub featured: Option<bool>,
    pub sort: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct PublicFighterCard {
    pub id: Uuid,
    pub slug: String,
    pub display_name: String,
    pub public_state: String,
    pub public_city: String,
    pub boxing_category: String,
    pub weight_class: Option<String>,
    pub short_story: String,
    pub verification_badge: bool,
    pub is_featured: bool,
    pub portrait_path: Option<String>,
    pub primary_campaign_id: Option<Uuid>,
    pub primary_equipment: Option<String>,
    pub goal_paise: i64,
    pub verified_raised_paise: i64,
    pub remaining_paise: i64,
    pub progress_percent: u8,
}

#[derive(Debug, Serialize)]
pub struct PaginatedFighters {
    pub items: Vec<PublicFighterCard>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
}

pub async fn list_fighters(
    State(state): State<AppState>,
    Query(query): Query<FighterQuery>,
) -> ApiResult<Json<PaginatedFighters>> {
    let (page, per_page, offset) = validate_pagination(query.page, query.per_page);
    let search = validate_search_query(query.q.as_deref());
    let state_filter = query
        .state
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 80)
        .map(ToOwned::to_owned);
    let category_filter = query
        .category
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 40)
        .map(ToOwned::to_owned);
    let equip_filter = query
        .equipment
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 60)
        .map(ToOwned::to_owned);
    let funding_status = match query.funding_status.as_deref() {
        Some("active") => Some("active"),
        Some("funded") => Some("funded"),
        Some("delivered") => Some("delivered"),
        _ => None,
    };
    let featured_only = query.featured.unwrap_or(false);

    // Strict allowlist for ORDER BY — never interpolate user input!
    let order_by = match query.sort.as_deref() {
        Some("progress_desc") => "COALESCE(pc.pct, 0) DESC, f.published_at DESC NULLS LAST",
        Some("progress_asc") => "COALESCE(pc.pct, 0) ASC, f.published_at DESC NULLS LAST",
        Some("name") => "f.display_name ASC",
        _ => "f.published_at DESC NULLS LAST, f.created_at DESC",
    };

    let sql = format!(
        r#"
        SELECT
            f.id, f.slug, f.display_name, f.public_state, f.public_city,
            f.boxing_category, f.weight_class, f.short_story,
            f.verification_badge, f.is_featured,
            (SELECT m.public_path FROM fighter_media m
             WHERE m.fighter_id = f.id AND m.is_public = TRUE AND m.media_role = 'portrait'
             ORDER BY m.sort_order ASC LIMIT 1) AS portrait_path,
            pc.id AS primary_campaign_id,
            pc.title AS primary_equipment,
            COALESCE(pc.goal_paise, 0)::bigint,
            COALESCE(pc.verified_raised_paise, 0)::bigint,
            COALESCE(pc.active_reserved_paise, 0)::bigint
        FROM fighters f
        LEFT JOIN LATERAL (
            SELECT c.id, c.title, c.goal_paise, c.verified_raised_paise, c.active_reserved_paise, c.state,
                   ec.slug AS cat_slug,
                   CASE WHEN c.goal_paise > 0 THEN (c.verified_raised_paise * 100 / c.goal_paise) ELSE 0 END AS pct
            FROM campaigns c
            JOIN equipment_categories ec ON ec.id = c.equipment_category_id
            WHERE c.fighter_id = f.id
              AND c.state IN ('PUBLISHED', 'FUNDING', 'FUNDED', 'PROCUREMENT_PENDING', 'PURCHASED', 'SHIPPED', 'DELIVERED', 'COMPLETED')
              AND ($4::text IS NULL OR ec.slug = $4)
            ORDER BY c.created_at DESC
            LIMIT 1
        ) pc ON TRUE
        WHERE f.status = 'published'
          AND ($1::text IS NULL OR f.display_name ILIKE '%' || $1 || '%' OR f.public_city ILIKE '%' || $1 || '%' OR f.public_state ILIKE '%' || $1 || '%')
          AND ($2::text IS NULL OR lower(f.public_state) = lower($2))
          AND ($3::text IS NULL OR f.boxing_category = $3)
          AND ($4::text IS NULL OR pc.id IS NOT NULL)
          AND ($5::boolean = FALSE OR f.is_featured = TRUE)
          AND (
              $6::text IS NULL
              OR ($6 = 'active' AND pc.state IN ('PUBLISHED', 'FUNDING'))
              OR ($6 = 'funded' AND pc.state IN ('FUNDED', 'PROCUREMENT_PENDING', 'PURCHASED', 'SHIPPED'))
              OR ($6 = 'delivered' AND pc.state IN ('DELIVERED', 'COMPLETED'))
          )
        ORDER BY {order_by}
        LIMIT $7 OFFSET $8
        "#
    );

    let rows: Vec<(
        Uuid,
        String,
        String,
        String,
        String,
        String,
        Option<String>,
        String,
        bool,
        bool,
        Option<String>,
        Option<Uuid>,
        Option<String>,
        i64,
        i64,
        i64,
    )> = sqlx::query_as(&sql)
        .bind(&search)
        .bind(&state_filter)
        .bind(&category_filter)
        .bind(&equip_filter)
        .bind(featured_only)
        .bind(funding_status)
        .bind(per_page)
        .bind(offset)
        .fetch_all(&state.pool)
        .await?;

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM fighters f
        WHERE f.status = 'published'
          AND ($1::text IS NULL OR f.display_name ILIKE '%' || $1 || '%' OR f.public_city ILIKE '%' || $1 || '%' OR f.public_state ILIKE '%' || $1 || '%')
          AND ($2::text IS NULL OR lower(f.public_state) = lower($2))
          AND ($3::text IS NULL OR f.boxing_category = $3)
          AND ($4::boolean = FALSE OR f.is_featured = TRUE)
        "#,
    )
    .bind(&search)
    .bind(&state_filter)
    .bind(&category_filter)
    .bind(featured_only)
    .fetch_one(&state.pool)
    .await?;

    let items = rows
        .into_iter()
        .map(
            |(
                id,
                slug,
                display_name,
                public_state,
                public_city,
                boxing_category,
                weight_class,
                short_story,
                verification_badge,
                is_featured,
                portrait_path,
                primary_campaign_id,
                primary_equipment,
                goal_i64,
                raised_i64,
                reserved_i64,
            )| {
                let goal = Paise::from_non_negative(goal_i64).unwrap_or(Paise::ZERO);
                let raised = Paise::from_non_negative(raised_i64).unwrap_or(Paise::ZERO);
                let reserved = Paise::from_non_negative(reserved_i64).unwrap_or(Paise::ZERO);
                let rem = Paise::remaining_toward(goal, raised, reserved).unwrap_or(Paise::ZERO);
                let pct = Paise::progress_percent_floor(raised, goal);
                PublicFighterCard {
                    id,
                    slug,
                    display_name,
                    public_state,
                    public_city,
                    boxing_category,
                    weight_class,
                    short_story,
                    verification_badge,
                    is_featured,
                    portrait_path,
                    primary_campaign_id,
                    primary_equipment,
                    goal_paise: goal_i64,
                    verified_raised_paise: raised_i64,
                    remaining_paise: rem.as_i64(),
                    progress_percent: pct,
                }
            },
        )
        .collect();

    Ok(Json(PaginatedFighters {
        items,
        total,
        page,
        per_page,
    }))
}

#[derive(Debug, Serialize)]
pub struct PublicAchievementDto {
    pub id: Uuid,
    pub title: String,
    pub competition: String,
    pub year: i32,
    pub result: String,
    pub verified: bool,
}

#[derive(Debug, Serialize)]
pub struct PublicCampaignDto {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub equipment_category: String,
    pub equipment_category_slug: String,
    pub required_quantity: i32,
    pub goal_paise: i64,
    pub estimated_procurement_paise: i64,
    pub verified_raised_paise: i64,
    pub active_reserved_paise: i64,
    pub remaining_paise: i64,
    pub progress_percent: u8,
    pub state: String,
    pub image_path: Option<String>,
    pub accepts_donations: bool,
}

#[derive(Debug, Serialize)]
pub struct PublicUpdateDto {
    pub id: Uuid,
    pub title: String,
    pub body: String,
    pub published_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize)]
pub struct PublicDeliveryDto {
    pub id: Uuid,
    pub campaign_id: Uuid,
    pub public_summary: String,
    pub condition_notes: String,
    pub redacted_invoice_path: Option<String>,
    pub confirmed_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct PublicFighterProfile {
    pub id: Uuid,
    pub slug: String,
    pub display_name: String,
    pub public_state: String,
    pub public_city: String,
    pub boxing_category: String,
    pub weight_class: Option<String>,
    pub stance: Option<String>,
    pub short_story: String,
    pub full_story: String,
    pub verification_badge: bool,
    pub portrait_path: Option<String>,
    pub cover_path: Option<String>,
    pub published_at: Option<DateTime<Utc>>,
    pub achievements: Vec<PublicAchievementDto>,
    pub campaigns: Vec<PublicCampaignDto>,
    pub updates: Vec<PublicUpdateDto>,
    pub deliveries: Vec<PublicDeliveryDto>,
}

pub async fn get_fighter_by_slug(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> ApiResult<Json<PublicFighterProfile>> {
    validate_slug(&slug)?;

    // Explicitly projects ONLY public fields; private_* columns are never selected.
    let row = sqlx::query_as::<
        _,
        (
            Uuid,
            String,
            String,
            String,
            String,
            String,
            Option<String>,
            Option<String>,
            String,
            String,
            bool,
            Option<DateTime<Utc>>,
        ),
    >(
        r#"
        SELECT id, slug, display_name, public_state, public_city, boxing_category,
               weight_class, stance, short_story, full_story, verification_badge, published_at
        FROM fighters
        WHERE slug = $1 AND status = 'published'
        "#,
    )
    .bind(&slug)
    .fetch_optional(&state.pool)
    .await?;

    let Some((
        id,
        slug,
        display_name,
        public_state,
        public_city,
        boxing_category,
        weight_class,
        stance,
        short_story,
        full_story,
        verification_badge,
        published_at,
    )) = row
    else {
        return Err(DomainError::NotFound.into());
    };

    let media: Vec<(String, String)> = sqlx::query_as(
        "SELECT media_role, public_path FROM fighter_media WHERE fighter_id = $1 AND is_public = TRUE ORDER BY sort_order ASC",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;
    let portrait_path = media
        .iter()
        .find(|(r, _)| r == "portrait")
        .map(|(_, p)| p.clone());
    let cover_path = media
        .iter()
        .find(|(r, _)| r == "cover")
        .map(|(_, p)| p.clone());

    let achievements: Vec<(Uuid, String, String, i32, String, bool)> = sqlx::query_as(
        "SELECT id, title, competition, year, result, verified FROM fighter_achievements WHERE fighter_id = $1 ORDER BY year DESC",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;

    let campaigns_raw: Vec<(
        Uuid,
        String,
        String,
        String,
        String,
        String,
        i32,
        i64,
        i64,
        i64,
        i64,
        String,
        Option<String>,
    )> = sqlx::query_as(
        r#"
        SELECT c.id, c.slug, c.title, c.description, ec.name, ec.slug,
               c.required_quantity, c.goal_paise, c.estimated_procurement_paise,
               c.verified_raised_paise, c.active_reserved_paise, c.state,
               COALESCE(c.image_path, ec.image_path)
        FROM campaigns c
        JOIN equipment_categories ec ON ec.id = c.equipment_category_id
        WHERE c.fighter_id = $1
          AND c.state IN ('PUBLISHED', 'FUNDING', 'FUNDED', 'PROCUREMENT_PENDING', 'PURCHASED', 'SHIPPED', 'DELIVERED', 'COMPLETED')
        ORDER BY c.created_at DESC
        "#,
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;

    let campaigns: Vec<PublicCampaignDto> = campaigns_raw
        .into_iter()
        .map(
            |(
                cid,
                cslug,
                title,
                desc,
                ec_name,
                ec_slug,
                qty,
                goal_i64,
                est_i64,
                raised_i64,
                res_i64,
                cstate,
                img,
            )| {
                let goal = Paise::from_non_negative(goal_i64).unwrap_or(Paise::ZERO);
                let raised = Paise::from_non_negative(raised_i64).unwrap_or(Paise::ZERO);
                let reserved = Paise::from_non_negative(res_i64).unwrap_or(Paise::ZERO);
                let rem = Paise::remaining_toward(goal, raised, reserved).unwrap_or(Paise::ZERO);
                let pct = Paise::progress_percent_floor(raised, goal);
                let accepts = matches!(cstate.as_str(), "PUBLISHED" | "FUNDING");
                PublicCampaignDto {
                    id: cid,
                    slug: cslug,
                    title,
                    description: desc,
                    equipment_category: ec_name,
                    equipment_category_slug: ec_slug,
                    required_quantity: qty,
                    goal_paise: goal_i64,
                    estimated_procurement_paise: est_i64,
                    verified_raised_paise: raised_i64,
                    active_reserved_paise: res_i64,
                    remaining_paise: rem.as_i64(),
                    progress_percent: pct,
                    state: cstate,
                    image_path: img,
                    accepts_donations: accepts,
                }
            },
        )
        .collect();

    let updates: Vec<(Uuid, String, String, Option<DateTime<Utc>>)> = sqlx::query_as(
        r#"
        SELECT cu.id, cu.title, cu.body, cu.published_at
        FROM campaign_updates cu
        JOIN campaigns c ON c.id = cu.campaign_id
        WHERE c.fighter_id = $1 AND cu.is_public = TRUE
        ORDER BY cu.published_at DESC NULLS LAST
        "#,
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;

    let deliveries: Vec<(Uuid, Uuid, String, String, Option<String>, DateTime<Utc>)> =
        sqlx::query_as(
            r#"
            SELECT dp.id, dp.campaign_id, dp.public_summary, dp.condition_notes, dp.redacted_invoice_path, dp.confirmed_at
            FROM delivery_proofs dp
            JOIN campaigns c ON c.id = dp.campaign_id
            WHERE c.fighter_id = $1 AND dp.is_public = TRUE
            ORDER BY dp.confirmed_at DESC
            "#,
        )
        .bind(id)
        .fetch_all(&state.pool)
        .await?;

    Ok(Json(PublicFighterProfile {
        id,
        slug,
        display_name,
        public_state,
        public_city,
        boxing_category,
        weight_class,
        stance,
        short_story,
        full_story,
        verification_badge,
        portrait_path,
        cover_path,
        published_at,
        achievements: achievements
            .into_iter()
            .map(
                |(aid, title, competition, year, result, verified)| PublicAchievementDto {
                    id: aid,
                    title,
                    competition,
                    year,
                    result,
                    verified,
                },
            )
            .collect(),
        campaigns,
        updates: updates
            .into_iter()
            .map(|(uid, title, body, published_at)| PublicUpdateDto {
                id: uid,
                title,
                body,
                published_at,
            })
            .collect(),
        deliveries: deliveries
            .into_iter()
            .map(
                |(
                    did,
                    campaign_id,
                    public_summary,
                    condition_notes,
                    redacted_invoice_path,
                    confirmed_at,
                )| {
                    PublicDeliveryDto {
                        id: did,
                        campaign_id,
                        public_summary,
                        condition_notes,
                        redacted_invoice_path,
                        confirmed_at,
                    }
                },
            )
            .collect(),
    }))
}

#[derive(Debug, Serialize)]
pub struct PublicStoryDto {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub excerpt: String,
    pub body: String,
    pub cover_image_path: Option<String>,
    pub ads_eligible: bool,
    pub published_at: Option<DateTime<Utc>>,
}

pub async fn list_stories(State(state): State<AppState>) -> ApiResult<Json<Vec<PublicStoryDto>>> {
    let rows: Vec<(Uuid, String, String, String, String, Option<String>, bool, Option<DateTime<Utc>>)> =
        sqlx::query_as(
            "SELECT id, slug, title, excerpt, body, cover_image_path, ads_eligible, published_at FROM stories WHERE status = 'published' ORDER BY published_at DESC NULLS LAST LIMIT 50",
        )
        .fetch_all(&state.pool)
        .await?;

    Ok(Json(
        rows.into_iter()
            .map(
                |(id, slug, title, excerpt, body, cover_image_path, ads_eligible, published_at)| {
                    PublicStoryDto {
                        id,
                        slug,
                        title,
                        excerpt,
                        body,
                        cover_image_path,
                        ads_eligible,
                        published_at,
                    }
                },
            )
            .collect(),
    ))
}

pub async fn get_story(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> ApiResult<Json<PublicStoryDto>> {
    validate_slug(&slug)?;
    let row: Option<(Uuid, String, String, String, String, Option<String>, bool, Option<DateTime<Utc>>)> =
        sqlx::query_as(
            "SELECT id, slug, title, excerpt, body, cover_image_path, ads_eligible, published_at FROM stories WHERE slug = $1 AND status = 'published'",
        )
        .bind(&slug)
        .fetch_optional(&state.pool)
        .await?;

    let Some((id, slug, title, excerpt, body, cover_image_path, ads_eligible, published_at)) = row
    else {
        return Err(DomainError::NotFound.into());
    };
    Ok(Json(PublicStoryDto {
        id,
        slug,
        title,
        excerpt,
        body,
        cover_image_path,
        ads_eligible,
        published_at,
    }))
}

#[derive(Debug, Serialize)]
pub struct ContentPageDto {
    pub slug: String,
    pub title: String,
    pub body: String,
    pub version: String,
    pub ads_eligible: bool,
    pub updated_at: DateTime<Utc>,
}

pub async fn get_content_page(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> ApiResult<Json<ContentPageDto>> {
    validate_slug(&slug)?;
    let row: Option<(String, String, String, String, bool, DateTime<Utc>)> = sqlx::query_as(
        "SELECT slug, title, body, version, ads_eligible, updated_at FROM content_pages WHERE slug = $1 AND is_published = TRUE",
    )
    .bind(&slug)
    .fetch_optional(&state.pool)
    .await?;

    let Some((slug, title, body, version, ads_eligible, updated_at)) = row else {
        return Err(DomainError::NotFound.into());
    };
    Ok(Json(ContentPageDto {
        slug,
        title,
        body,
        version,
        ads_eligible,
        updated_at,
    }))
}

#[derive(Debug, Serialize)]
pub struct PublicProofDto {
    pub id: Uuid,
    pub campaign_title: String,
    pub fighter_slug: String,
    pub fighter_name: String,
    pub public_summary: String,
    pub condition_notes: String,
    pub redacted_invoice_path: Option<String>,
    pub confirmed_at: DateTime<Utc>,
}

pub async fn list_public_proofs(
    State(state): State<AppState>,
) -> ApiResult<Json<Vec<PublicProofDto>>> {
    let rows: Vec<(Uuid, String, String, String, String, String, Option<String>, DateTime<Utc>)> =
        sqlx::query_as(
            r#"
            SELECT dp.id, c.title, f.slug, f.display_name, dp.public_summary, dp.condition_notes, dp.redacted_invoice_path, dp.confirmed_at
            FROM delivery_proofs dp
            JOIN campaigns c ON c.id = dp.campaign_id
            JOIN fighters f ON f.id = c.fighter_id
            WHERE dp.is_public = TRUE AND f.status = 'published'
            ORDER BY dp.confirmed_at DESC
            LIMIT 30
            "#,
        )
        .fetch_all(&state.pool)
        .await?;

    Ok(Json(
        rows.into_iter()
            .map(
                |(
                    id,
                    campaign_title,
                    fighter_slug,
                    fighter_name,
                    public_summary,
                    condition_notes,
                    redacted_invoice_path,
                    confirmed_at,
                )| {
                    PublicProofDto {
                        id,
                        campaign_title,
                        fighter_slug,
                        fighter_name,
                        public_summary,
                        condition_notes,
                        redacted_invoice_path,
                        confirmed_at,
                    }
                },
            )
            .collect(),
    ))
}

#[derive(Debug, Deserialize)]
pub struct AdConfigQuery {
    pub path: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PublicAdSlot {
    pub placement_key: String,
    pub provider_code: String,
    pub publisher_id: String,
    pub ad_slot_id: String,
    pub show_desktop: bool,
    pub show_mobile: bool,
    pub require_consent: bool,
    pub reserved_height_px: i32,
}

#[derive(Debug, Serialize)]
pub struct PublicAdConfigResponse {
    pub enabled: bool,
    pub placements: Vec<PublicAdSlot>,
}

/// Strictly enforces global kill switch, provider approval, and page allowlists.
/// Never returns ads on checkout, auth, donor, guest tracking, or admin pages.
pub async fn public_ads_config(
    State(state): State<AppState>,
    Query(query): Query<AdConfigQuery>,
) -> ApiResult<Json<PublicAdConfigResponse>> {
    let path = query.path.as_deref().unwrap_or("/");
    if !is_ad_allowed_on_path(path) {
        return Ok(Json(PublicAdConfigResponse {
            enabled: false,
            placements: Vec::new(),
        }));
    }

    let setting: Option<serde_json::Value> =
        sqlx::query_scalar("SELECT value FROM platform_settings WHERE key = 'advertising'")
            .fetch_optional(&state.pool)
            .await?;
    let global_enabled = setting
        .as_ref()
        .and_then(|v| v.get("globalEnabled"))
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
        && state.config.ads_global_enabled;
    let kill_switch = setting
        .as_ref()
        .and_then(|v| v.get("globalKillSwitch"))
        .and_then(|v| v.as_bool())
        .unwrap_or(true)
        || state.config.ads_global_kill_switch;

    if !global_enabled || kill_switch {
        return Ok(Json(PublicAdConfigResponse {
            enabled: false,
            placements: Vec::new(),
        }));
    }

    let rows: Vec<(String, String, String, String, bool, bool, bool, i32, Vec<String>)> =
        sqlx::query_as(
            r#"
            SELECT p.placement_key, pr.code, pr.publisher_id, p.ad_slot_id,
                   p.show_desktop, p.show_mobile, pr.require_consent, p.reserved_height_px, p.page_allowlist
            FROM ad_placements p
            JOIN ad_providers pr ON pr.id = p.provider_id
            WHERE p.is_enabled = TRUE
              AND pr.is_enabled = TRUE
              AND pr.is_supported = TRUE
              AND pr.approval_status = 'approved'
              AND pr.publisher_id IS NOT NULL
              AND p.ad_slot_id IS NOT NULL
            "#,
        )
        .fetch_all(&state.pool)
        .await?;

    let placements: Vec<PublicAdSlot> = rows
        .into_iter()
        .filter(|(_, _, _, _, _, _, _, _, allowlist)| {
            allowlist
                .iter()
                .any(|allowed| path == allowed || path.starts_with(&format!("{allowed}/")))
        })
        .map(
            |(
                placement_key,
                provider_code,
                publisher_id,
                ad_slot_id,
                show_desktop,
                show_mobile,
                require_consent,
                reserved_height_px,
                _,
            )| {
                PublicAdSlot {
                    placement_key,
                    provider_code,
                    publisher_id,
                    ad_slot_id,
                    show_desktop,
                    show_mobile,
                    require_consent,
                    reserved_height_px,
                }
            },
        )
        .collect();

    Ok(Json(PublicAdConfigResponse {
        enabled: !placements.is_empty(),
        placements,
    }))
}

pub async fn list_announcements(
    State(state): State<AppState>,
) -> ApiResult<Json<serde_json::Value>> {
    let value: Option<serde_json::Value> =
        sqlx::query_scalar("SELECT value FROM platform_settings WHERE key = 'announcements'")
            .fetch_optional(&state.pool)
            .await?;

    Ok(Json(match value {
        Some(v) if v.is_array() => v,
        _ => serde_json::json!([]),
    }))
}
