-- FIGHTFOR initial normalized PostgreSQL schema
-- All monetary amounts are stored strictly as BIGINT integer minor units (INR paise).
-- No floating-point columns are used for financial values.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. IDENTITY & RBAC
-- ============================================================================

CREATE TABLE users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email               TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
    email_normalized    TEXT NOT NULL UNIQUE CHECK (email_normalized = lower(btrim(email))),
    full_name           TEXT NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 160),
    phone               TEXT CHECK (phone IS NULL OR char_length(phone) BETWEEN 6 AND 24),
    password_hash       TEXT NOT NULL,
    email_verified_at   TIMESTAMPTZ,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    is_staff            BOOLEAN NOT NULL DEFAULT FALSE,
    deletion_requested_at TIMESTAMPTZ,
    deleted_at          TIMESTAMPTZ,
    failed_login_count  INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
    locked_until        TIMESTAMPTZ,
    last_login_at       TIMESTAMPTZ,
    password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z][A-Z0-9_]{1,40}$'),
    name        TEXT NOT NULL,
    description TEXT NOT NULL,
    is_staff    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE permissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_.:]{2,80}$'),
    description TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE role_permissions (
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id     UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE sessions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash          BYTEA NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    mfa_verified        BOOLEAN NOT NULL DEFAULT FALSE,
    reauthenticated_at  TIMESTAMPTZ,
    ip_address          TEXT,
    user_agent_hash     BYTEA,
    csrf_secret_hash    BYTEA NOT NULL CHECK (octet_length(csrf_secret_hash) = 32),
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    last_seen_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (expires_at > created_at)
);
CREATE INDEX idx_sessions_user_active ON sessions(user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE auth_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose     TEXT NOT NULL CHECK (purpose IN ('email_verify', 'password_reset', 'email_change', 'account_delete')),
    token_hash  BYTEA NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
    expires_at  TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (expires_at > created_at)
);
CREATE INDEX idx_auth_tokens_user_purpose ON auth_tokens(user_id, purpose) WHERE consumed_at IS NULL;

CREATE TABLE mfa_credentials (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    method          TEXT NOT NULL DEFAULT 'totp' CHECK (method IN ('totp')),
    secret_enc      BYTEA NOT NULL,
    secret_nonce    BYTEA NOT NULL,
    is_enabled      BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at     TIMESTAMPTZ,
    last_used_step  BIGINT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, method)
);

CREATE TABLE recovery_codes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash   TEXT NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_recovery_codes_user_unused ON recovery_codes(user_id) WHERE used_at IS NULL;

-- ============================================================================
-- 2. FIGHTERS & SAFEGUARDING
-- ============================================================================

CREATE TABLE fighters (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) <= 120),
    display_name        TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 120),
    public_state        TEXT NOT NULL CHECK (char_length(btrim(public_state)) BETWEEN 2 AND 80),
    public_city         TEXT NOT NULL CHECK (char_length(btrim(public_city)) BETWEEN 2 AND 80),
    boxing_category     TEXT NOT NULL CHECK (boxing_category IN ('Youth', 'Junior', 'Elite', 'Women', 'Para-Boxing', 'Amateur')),
    weight_class        TEXT CHECK (weight_class IS NULL OR char_length(weight_class) <= 60),
    stance              TEXT CHECK (stance IS NULL OR stance IN ('Orthodox', 'Southpaw', 'Switch')),
    short_story         TEXT NOT NULL CHECK (char_length(short_story) <= 500),
    full_story          TEXT NOT NULL,
    is_minor            BOOLEAN NOT NULL DEFAULT FALSE,
    status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_verification', 'verified', 'published', 'unpublished', 'archived', 'rejected')),
    is_featured         BOOLEAN NOT NULL DEFAULT FALSE,
    verification_badge  BOOLEAN NOT NULL DEFAULT FALSE,
    -- Private fields separated from public projections (never returned in public DTOs)
    private_full_legal_name   TEXT,
    private_address           TEXT,
    private_phone             TEXT,
    private_coach_contact     TEXT,
    private_birth_year        INTEGER CHECK (private_birth_year IS NULL OR private_birth_year BETWEEN 1940 AND 2026),
    created_by          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    published_at        TIMESTAMPTZ,
    archived_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fighters_public_list ON fighters(status, public_state, boxing_category, created_at DESC)
    WHERE status = 'published';
CREATE INDEX idx_fighters_featured ON fighters(is_featured, published_at DESC)
    WHERE status = 'published' AND is_featured = TRUE;
CREATE INDEX idx_fighters_name_search ON fighters USING gin (to_tsvector('english', display_name || ' ' || public_city || ' ' || public_state));

CREATE TABLE consent_records (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_type        TEXT NOT NULL CHECK (subject_type IN ('fighter', 'guardian', 'donor', 'visitor')),
    fighter_id          UUID REFERENCES fighters(id) ON DELETE RESTRICT,
    user_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    consent_scope       TEXT NOT NULL CHECK (consent_scope IN ('profile_publication', 'photography', 'minor_guardian', 'story_publication', 'delivery_proof_photo', 'privacy_policy', 'donation_terms', 'advertising_cookies')),
    version             TEXT NOT NULL,
    granted             BOOLEAN NOT NULL,
    guardian_name       TEXT,
    guardian_relation   TEXT,
    evidence_object_key TEXT,
    recorded_by         UUID REFERENCES users(id) ON DELETE SET NULL,
    granted_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at          TIMESTAMPTZ,
    metadata            JSONB NOT NULL DEFAULT '{}'::jsonb,
    CHECK (
        (consent_scope <> 'minor_guardian')
        OR (guardian_name IS NOT NULL AND guardian_relation IS NOT NULL)
    )
);
CREATE INDEX idx_consent_fighter ON consent_records(fighter_id, consent_scope) WHERE fighter_id IS NOT NULL;

CREATE TABLE fighter_documents (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fighter_id      UUID NOT NULL REFERENCES fighters(id) ON DELETE RESTRICT,
    document_type   TEXT NOT NULL CHECK (document_type IN ('identity_verification', 'club_letter', 'guardian_consent', 'coach_attestation', 'medical_clearance', 'other')),
    storage_key     TEXT NOT NULL UNIQUE,
    original_name   TEXT NOT NULL,
    mime_type       TEXT NOT NULL,
    size_bytes      BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
    sha256_hex      TEXT NOT NULL CHECK (char_length(sha256_hex) = 64),
    scan_status     TEXT NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'quarantined', 'unavailable')),
    uploaded_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fighter_documents_fighter ON fighter_documents(fighter_id);

CREATE TABLE fighter_media (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fighter_id      UUID NOT NULL REFERENCES fighters(id) ON DELETE CASCADE,
    media_role      TEXT NOT NULL CHECK (media_role IN ('portrait', 'cover', 'gallery', 'delivery_proof')),
    storage_key     TEXT NOT NULL UNIQUE,
    public_path     TEXT NOT NULL,
    alt_text        TEXT NOT NULL CHECK (char_length(btrim(alt_text)) BETWEEN 3 AND 240),
    mime_type       TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
    width_px        INTEGER CHECK (width_px IS NULL OR width_px > 0),
    height_px       INTEGER CHECK (height_px IS NULL OR height_px > 0),
    size_bytes      BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 15728640),
    sha256_hex      TEXT NOT NULL CHECK (char_length(sha256_hex) = 64),
    exif_stripped   BOOLEAN NOT NULL DEFAULT FALSE,
    scan_status     TEXT NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'quarantined', 'unavailable')),
    is_public       BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    consent_id      UUID REFERENCES consent_records(id) ON DELETE RESTRICT,
    uploaded_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fighter_media_fighter ON fighter_media(fighter_id, media_role, sort_order);

CREATE TABLE fighter_achievements (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fighter_id      UUID NOT NULL REFERENCES fighters(id) ON DELETE CASCADE,
    title           TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
    competition     TEXT NOT NULL CHECK (char_length(btrim(competition)) BETWEEN 2 AND 180),
    year            INTEGER NOT NULL CHECK (year BETWEEN 1990 AND 2035),
    result          TEXT NOT NULL CHECK (char_length(btrim(result)) BETWEEN 2 AND 80),
    verified        BOOLEAN NOT NULL DEFAULT FALSE,
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fighter_achievements_fighter ON fighter_achievements(fighter_id, year DESC);

CREATE TABLE fighter_verifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fighter_id      UUID NOT NULL REFERENCES fighters(id) ON DELETE RESTRICT,
    verifier_id     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    decision        TEXT NOT NULL CHECK (decision IN ('approved', 'rejected', 'revoked', 'needs_info')),
    checklist       JSONB NOT NULL DEFAULT '{}'::jsonb,
    notes_redacted  TEXT NOT NULL,
    consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
    guardian_consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fighter_verifications_fighter ON fighter_verifications(fighter_id, created_at DESC);

-- ============================================================================
-- 3. EQUIPMENT & CAMPAIGNS
-- ============================================================================

CREATE TABLE equipment_categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
    name        TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    image_path  TEXT,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE equipment_catalog (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id         UUID NOT NULL REFERENCES equipment_categories(id) ON DELETE RESTRICT,
    sku                 TEXT NOT NULL UNIQUE,
    name                TEXT NOT NULL,
    specification       TEXT NOT NULL,
    estimated_cost_paise BIGINT NOT NULL CHECK (estimated_cost_paise > 0),
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    image_path          TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE campaigns (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fighter_id                  UUID NOT NULL REFERENCES fighters(id) ON DELETE RESTRICT,
    equipment_category_id       UUID NOT NULL REFERENCES equipment_categories(id) ON DELETE RESTRICT,
    equipment_catalog_id        UUID REFERENCES equipment_catalog(id) ON DELETE SET NULL,
    slug                        TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) <= 140),
    title                       TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
    description                 TEXT NOT NULL,
    required_quantity           INTEGER NOT NULL CHECK (required_quantity BETWEEN 1 AND 50),
    goal_paise                  BIGINT NOT NULL CHECK (goal_paise > 0),
    estimated_procurement_paise BIGINT NOT NULL CHECK (estimated_procurement_paise > 0),
    -- Cached aggregates strictly updated inside locked financial transactions & reconcilable from ledger
    verified_raised_paise       BIGINT NOT NULL DEFAULT 0 CHECK (verified_raised_paise >= 0),
    active_reserved_paise       BIGINT NOT NULL DEFAULT 0 CHECK (active_reserved_paise >= 0),
    refunded_paise              BIGINT NOT NULL DEFAULT 0 CHECK (refunded_paise >= 0),
    currency                    TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    state                       TEXT NOT NULL DEFAULT 'DRAFT' CHECK (state IN (
        'DRAFT', 'PUBLISHED', 'FUNDING', 'FUNDED', 'PROCUREMENT_PENDING',
        'PURCHASED', 'SHIPPED', 'DELIVERED', 'COMPLETED',
        'PAUSED', 'CANCELLED', 'REFUND_REQUIRED', 'DISPUTED', 'ARCHIVED'
    )),
    image_path                  TEXT,
    created_by                  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by                  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    published_at                TIMESTAMPTZ,
    funded_at                   TIMESTAMPTZ,
    completed_at                TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (verified_raised_paise + active_reserved_paise <= goal_paise OR state IN ('DISPUTED', 'REFUND_REQUIRED', 'CANCELLED'))
);
CREATE INDEX idx_campaigns_fighter ON campaigns(fighter_id);
CREATE INDEX idx_campaigns_state_category ON campaigns(state, equipment_category_id, created_at DESC);
CREATE INDEX idx_campaigns_public ON campaigns(state, verified_raised_paise, goal_paise)
    WHERE state IN ('PUBLISHED', 'FUNDING', 'FUNDED', 'PROCUREMENT_PENDING', 'PURCHASED', 'SHIPPED', 'DELIVERED', 'COMPLETED');

CREATE TABLE campaign_state_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id     UUID NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
    from_state      TEXT,
    to_state        TEXT NOT NULL,
    actor_id        UUID REFERENCES users(id) ON DELETE RESTRICT,
    reason          TEXT NOT NULL,
    evidence_ref    TEXT,
    request_id      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_campaign_state_events_campaign ON campaign_state_events(campaign_id, created_at DESC);

CREATE TABLE campaign_updates (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id     UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    title           TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
    body            TEXT NOT NULL,
    is_public       BOOLEAN NOT NULL DEFAULT FALSE,
    published_at    TIMESTAMPTZ,
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_campaign_updates_public ON campaign_updates(campaign_id, published_at DESC) WHERE is_public = TRUE;

-- ============================================================================
-- 4. DONATIONS, RESERVATIONS, PAYMENTS, RECEIPTS & RECONCILIATION
-- ============================================================================

CREATE TABLE donations (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_code          TEXT NOT NULL UNIQUE,
    campaign_id             UUID NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
    donor_user_id           UUID REFERENCES users(id) ON DELETE SET NULL,
    is_guest                BOOLEAN NOT NULL,
    donor_name              TEXT NOT NULL CHECK (char_length(btrim(donor_name)) BETWEEN 1 AND 160),
    donor_email             TEXT NOT NULL CHECK (char_length(donor_email) BETWEEN 3 AND 254),
    donor_email_normalized  TEXT NOT NULL,
    donor_country           TEXT NOT NULL DEFAULT 'IN' CHECK (donor_country = 'IN'),
    donor_pan_last4         TEXT CHECK (donor_pan_last4 IS NULL OR donor_pan_last4 ~ '^[A-Z0-9]{4}$'),
    is_anonymous_public     BOOLEAN NOT NULL DEFAULT TRUE,
    amount_paise            BIGINT NOT NULL CHECK (amount_paise > 0),
    estimated_fee_paise     BIGINT NOT NULL DEFAULT 0 CHECK (estimated_fee_paise >= 0),
    actual_fee_paise        BIGINT NOT NULL DEFAULT 0 CHECK (actual_fee_paise >= 0),
    currency                TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    status                  TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN (
        'initiated', 'pending', 'failed', 'succeeded', 'refunded', 'partially_refunded', 'disputed', 'reconciliation_required', 'expired'
    )),
    terms_accepted_at       TIMESTAMPTZ NOT NULL,
    terms_version           TEXT NOT NULL,
    privacy_accepted_at     TIMESTAMPTZ NOT NULL,
    idempotency_key         TEXT NOT NULL UNIQUE,
    refunded_paise          BIGINT NOT NULL DEFAULT 0 CHECK (refunded_paise >= 0 AND refunded_paise <= amount_paise),
    note_to_team            TEXT CHECK (note_to_team IS NULL OR char_length(note_to_team) <= 500),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((is_guest = TRUE AND donor_user_id IS NULL) OR (is_guest = FALSE AND donor_user_id IS NOT NULL))
);
CREATE INDEX idx_donations_donor ON donations(donor_user_id, created_at DESC) WHERE donor_user_id IS NOT NULL;
CREATE INDEX idx_donations_campaign_status ON donations(campaign_id, status, created_at DESC);
CREATE INDEX idx_donations_email_norm ON donations(donor_email_normalized);

CREATE TABLE funding_reservations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id     UUID NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
    donation_id     UUID NOT NULL UNIQUE REFERENCES donations(id) ON DELETE RESTRICT,
    amount_paise    BIGINT NOT NULL CHECK (amount_paise > 0),
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'converted', 'released', 'expired')),
    expires_at      TIMESTAMPTZ NOT NULL,
    resolved_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (expires_at > created_at)
);
CREATE INDEX idx_funding_reservations_active_exp ON funding_reservations(expires_at) WHERE status = 'active';
CREATE INDEX idx_funding_reservations_campaign ON funding_reservations(campaign_id, status);

CREATE TABLE guest_access_credentials (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donation_id     UUID NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
    token_hash      BYTEA NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    kind            TEXT NOT NULL CHECK (kind IN ('exchange_token', 'session_token', 'recovery_token')),
    expires_at      TIMESTAMPTZ NOT NULL,
    consumed_at     TIMESTAMPTZ,
    revoked_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_guest_creds_donation ON guest_access_credentials(donation_id, kind);

CREATE TABLE payment_orders (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donation_id         UUID NOT NULL REFERENCES donations(id) ON DELETE RESTRICT,
    provider            TEXT NOT NULL CHECK (provider IN ('razorpay')),
    mode                TEXT NOT NULL CHECK (mode IN ('sandbox', 'live')),
    idempotency_key     TEXT NOT NULL UNIQUE,
    provider_order_id   TEXT UNIQUE,
    amount_paise        BIGINT NOT NULL CHECK (amount_paise > 0),
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    status              TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('creating', 'created', 'attempted', 'paid', 'failed', 'expired', 'ambiguous')),
    raw_meta_redacted   JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_orders_donation ON payment_orders(donation_id);

CREATE TABLE payment_transactions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donation_id         UUID NOT NULL REFERENCES donations(id) ON DELETE RESTRICT,
    payment_order_id    UUID NOT NULL REFERENCES payment_orders(id) ON DELETE RESTRICT,
    provider            TEXT NOT NULL CHECK (provider IN ('razorpay')),
    mode                TEXT NOT NULL CHECK (mode IN ('sandbox', 'live')),
    provider_payment_id TEXT NOT NULL UNIQUE,
    amount_paise        BIGINT NOT NULL CHECK (amount_paise > 0),
    fee_paise           BIGINT NOT NULL DEFAULT 0 CHECK (fee_paise >= 0),
    tax_on_fee_paise    BIGINT NOT NULL DEFAULT 0 CHECK (tax_on_fee_paise >= 0),
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    method_category     TEXT,
    status              TEXT NOT NULL CHECK (status IN ('authorized', 'captured', 'failed', 'refunded', 'partially_refunded', 'disputed')),
    captured_at         TIMESTAMPTZ,
    raw_meta_redacted   JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_tx_donation ON payment_transactions(donation_id);

CREATE TABLE payment_webhooks (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider            TEXT NOT NULL CHECK (provider IN ('razorpay')),
    provider_event_id   TEXT NOT NULL,
    event_type          TEXT NOT NULL,
    signature_valid     BOOLEAN NOT NULL,
    payload_sha256      TEXT NOT NULL CHECK (char_length(payload_sha256) = 64),
    payload_redacted    JSONB NOT NULL DEFAULT '{}'::jsonb,
    processing_status   TEXT NOT NULL DEFAULT 'received' CHECK (processing_status IN ('received', 'processed', 'ignored_duplicate', 'rejected', 'failed', 'reconciliation_required')),
    error_summary       TEXT,
    received_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at        TIMESTAMPTZ,
    UNIQUE (provider, provider_event_id)
);

CREATE TABLE refunds (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donation_id         UUID NOT NULL REFERENCES donations(id) ON DELETE RESTRICT,
    payment_tx_id       UUID REFERENCES payment_transactions(id) ON DELETE RESTRICT,
    provider_refund_id  TEXT UNIQUE,
    amount_paise        BIGINT NOT NULL CHECK (amount_paise > 0),
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    reason              TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'pending_approval', 'approved', 'submitted', 'processed', 'rejected', 'failed')),
    requested_by        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    approved_by         UUID REFERENCES users(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approved_by IS NULL OR approved_by <> requested_by)
);
CREATE INDEX idx_refunds_donation ON refunds(donation_id);

CREATE TABLE settlements (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider                TEXT NOT NULL CHECK (provider IN ('razorpay')),
    provider_settlement_id  TEXT NOT NULL UNIQUE,
    gross_paise             BIGINT NOT NULL CHECK (gross_paise >= 0),
    fee_paise               BIGINT NOT NULL DEFAULT 0 CHECK (fee_paise >= 0),
    tax_paise               BIGINT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
    net_paise               BIGINT NOT NULL CHECK (net_paise >= 0),
    currency                TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    settled_at              TIMESTAMPTZ NOT NULL,
    status                  TEXT NOT NULL CHECK (status IN ('pending', 'settled', 'reconciled', 'mismatch')),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (gross_paise - fee_paise - tax_paise = net_paise)
);

CREATE TABLE reconciliation_records (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope               TEXT NOT NULL CHECK (scope IN ('payment', 'settlement', 'refund', 'campaign_balance', 'ledger_trial')),
    reference_type      TEXT NOT NULL,
    reference_id        UUID,
    expected_paise      BIGINT NOT NULL,
    actual_paise        BIGINT NOT NULL,
    discrepancy_paise   BIGINT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'escalated')),
    notes               TEXT NOT NULL,
    resolved_by         UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_reconciliation_open ON reconciliation_records(status, created_at DESC) WHERE status <> 'resolved';

CREATE TABLE receipts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_number  TEXT NOT NULL UNIQUE,
    donation_id     UUID NOT NULL UNIQUE REFERENCES donations(id) ON DELETE RESTRICT,
    amount_paise    BIGINT NOT NULL CHECK (amount_paise > 0),
    currency        TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    is_tax_receipt  BOOLEAN NOT NULL DEFAULT FALSE,
    receipt_type    TEXT NOT NULL DEFAULT 'acknowledgment' CHECK (receipt_type IN ('acknowledgment', 'tax_eligible')),
    issued_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    snapshot        JSONB NOT NULL,
    CHECK (is_tax_receipt = FALSE OR receipt_type = 'tax_eligible')
);

-- ============================================================================
-- 5. DOUBLE-ENTRY FINANCIAL LEDGER
-- ============================================================================

CREATE TABLE ledger_accounts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            TEXT NOT NULL UNIQUE CHECK (code ~ '^[0-9]{4}-[A-Z0-9_]+$'),
    name            TEXT NOT NULL,
    account_type    TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense')),
    normal_balance  TEXT NOT NULL CHECK (normal_balance IN ('debit', 'credit')),
    is_restricted   BOOLEAN NOT NULL DEFAULT FALSE,
    currency        TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ledger_transactions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tx_number           TEXT NOT NULL UNIQUE,
    idempotency_key     TEXT NOT NULL UNIQUE,
    tx_type             TEXT NOT NULL CHECK (tx_type IN (
        'donation_captured', 'payment_fee', 'settlement', 'refund_issued',
        'chargeback', 'equipment_purchase', 'delivery_expense',
        'ad_revenue_accrued', 'ad_revenue_received', 'operating_expense',
        'adjustment_reversal', 'opening_entry'
    )),
    description         TEXT NOT NULL,
    reference_type      TEXT NOT NULL,
    reference_id        UUID,
    campaign_id         UUID REFERENCES campaigns(id) ON DELETE RESTRICT,
    reverses_tx_id      UUID REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    is_posted           BOOLEAN NOT NULL DEFAULT TRUE,
    posted_by           UUID REFERENCES users(id) ON DELETE RESTRICT,
    posted_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ledger_tx_campaign ON ledger_transactions(campaign_id, posted_at DESC) WHERE campaign_id IS NOT NULL;
CREATE INDEX idx_ledger_tx_ref ON ledger_transactions(reference_type, reference_id);

CREATE TABLE ledger_entries (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id  UUID NOT NULL REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
    account_id      UUID NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
    campaign_id     UUID REFERENCES campaigns(id) ON DELETE RESTRICT,
    debit_paise     BIGINT NOT NULL DEFAULT 0 CHECK (debit_paise >= 0),
    credit_paise    BIGINT NOT NULL DEFAULT 0 CHECK (credit_paise >= 0),
    memo            TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((debit_paise > 0 AND credit_paise = 0) OR (credit_paise > 0 AND debit_paise = 0))
);
CREATE INDEX idx_ledger_entries_tx ON ledger_entries(transaction_id);
CREATE INDEX idx_ledger_entries_account ON ledger_entries(account_id, created_at DESC);
CREATE INDEX idx_ledger_entries_campaign ON ledger_entries(campaign_id) WHERE campaign_id IS NOT NULL;

CREATE TABLE financial_approvals (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_type     TEXT NOT NULL CHECK (action_type IN ('refund', 'purchase_order', 'ledger_adjustment', 'operating_expense', 'settlement_override')),
    resource_type   TEXT NOT NULL,
    resource_id     UUID NOT NULL,
    amount_paise    BIGINT NOT NULL CHECK (amount_paise > 0),
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    requested_by    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    approver_id     UUID REFERENCES users(id) ON DELETE RESTRICT,
    justification   TEXT NOT NULL,
    decision_notes  TEXT,
    decided_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approver_id IS NULL OR approver_id <> requested_by)
);
CREATE INDEX idx_financial_approvals_pending ON financial_approvals(status, created_at DESC) WHERE status = 'pending';

-- ============================================================================
-- 6. PROCUREMENT, SHIPMENTS & DELIVERY PROOF
-- ============================================================================

CREATE TABLE vendors (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            TEXT NOT NULL UNIQUE,
    gstin_redacted  TEXT,
    contact_name    TEXT NOT NULL,
    contact_email   TEXT NOT NULL,
    contact_phone   TEXT,
    city            TEXT NOT NULL,
    state           TEXT NOT NULL,
    is_verified     BOOLEAN NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE purchase_orders (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    po_number               TEXT NOT NULL UNIQUE,
    campaign_id             UUID NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
    vendor_id               UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
    equipment_total_paise   BIGINT NOT NULL CHECK (equipment_total_paise > 0),
    delivery_paise          BIGINT NOT NULL DEFAULT 0 CHECK (delivery_paise >= 0),
    tax_paise               BIGINT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
    total_paise             BIGINT NOT NULL CHECK (total_paise > 0),
    currency                TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    status                  TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'ordered', 'invoiced', 'cancelled', 'closed')),
    invoice_object_key      TEXT,
    redacted_invoice_path   TEXT,
    created_by              UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    approved_by             UUID REFERENCES users(id) ON DELETE RESTRICT,
    ordered_at              TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (equipment_total_paise + delivery_paise + tax_paise = total_paise),
    CHECK (approved_by IS NULL OR approved_by <> created_by)
);
CREATE INDEX idx_purchase_orders_campaign ON purchase_orders(campaign_id);

CREATE TABLE purchase_items (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id   UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    equipment_catalog_id UUID REFERENCES equipment_catalog(id) ON DELETE SET NULL,
    description         TEXT NOT NULL,
    quantity            INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_paise    BIGINT NOT NULL CHECK (unit_price_paise > 0),
    line_total_paise    BIGINT NOT NULL CHECK (line_total_paise > 0),
    CHECK (quantity * unit_price_paise = line_total_paise)
);

CREATE TABLE shipments (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id       UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    carrier_name            TEXT NOT NULL,
    tracking_number_private TEXT,
    public_status_label     TEXT NOT NULL,
    shipped_at              TIMESTAMPTZ,
    estimated_delivery_at   TIMESTAMPTZ,
    delivered_at            TIMESTAMPTZ,
    status                  TEXT NOT NULL DEFAULT 'preparing' CHECK (status IN ('preparing', 'dispatched', 'in_transit', 'delivered', 'exception')),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE delivery_proofs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id         UUID NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
    shipment_id         UUID REFERENCES shipments(id) ON DELETE RESTRICT,
    condition_notes     TEXT NOT NULL,
    public_summary      TEXT NOT NULL,
    proof_media_id      UUID REFERENCES fighter_media(id) ON DELETE SET NULL,
    redacted_invoice_path TEXT,
    confirmed_by        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    confirmed_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    is_public           BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_delivery_proofs_public ON delivery_proofs(campaign_id, confirmed_at DESC) WHERE is_public = TRUE;

-- ============================================================================
-- 7. CONTENT & ADVERTISEMENTS
-- ============================================================================

CREATE TABLE stories (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    fighter_id      UUID REFERENCES fighters(id) ON DELETE SET NULL,
    title           TEXT NOT NULL,
    excerpt         TEXT NOT NULL,
    body            TEXT NOT NULL,
    cover_image_path TEXT,
    status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    ads_eligible    BOOLEAN NOT NULL DEFAULT FALSE,
    published_at    TIMESTAMPTZ,
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE content_pages (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
    title           TEXT NOT NULL,
    body            TEXT NOT NULL,
    version         TEXT NOT NULL DEFAULT '1.0',
    is_published    BOOLEAN NOT NULL DEFAULT TRUE,
    ads_eligible    BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ad_providers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            TEXT NOT NULL UNIQUE CHECK (code IN ('google_adsense', 'meta_future')),
    display_name    TEXT NOT NULL,
    is_supported    BOOLEAN NOT NULL DEFAULT FALSE,
    is_enabled      BOOLEAN NOT NULL DEFAULT FALSE,
    publisher_id    TEXT,
    require_consent BOOLEAN NOT NULL DEFAULT TRUE,
    approval_status TEXT NOT NULL DEFAULT 'not_approved' CHECK (approval_status IN ('not_approved', 'pending_review', 'approved', 'suspended')),
    updated_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ad_placements (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id     UUID NOT NULL REFERENCES ad_providers(id) ON DELETE RESTRICT,
    placement_key   TEXT NOT NULL UNIQUE CHECK (placement_key IN ('directory_sidebar', 'story_footer', 'public_content_footer')),
    page_allowlist  TEXT[] NOT NULL,
    ad_slot_id      TEXT,
    show_desktop    BOOLEAN NOT NULL DEFAULT TRUE,
    show_mobile     BOOLEAN NOT NULL DEFAULT FALSE,
    is_enabled      BOOLEAN NOT NULL DEFAULT FALSE,
    reserved_height_px INTEGER NOT NULL DEFAULT 250 CHECK (reserved_height_px BETWEEN 50 AND 600),
    updated_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ad_revenue_records (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id     UUID NOT NULL REFERENCES ad_providers(id) ON DELETE RESTRICT,
    period_start    DATE NOT NULL,
    period_end      DATE NOT NULL,
    amount_paise    BIGINT NOT NULL CHECK (amount_paise > 0),
    currency        TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    status          TEXT NOT NULL CHECK (status IN ('estimated', 'accrued', 'received', 'adjusted')),
    reference_note  TEXT NOT NULL,
    ledger_tx_id    UUID REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
    recorded_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (period_end >= period_start)
);

-- ============================================================================
-- 8. OPERATIONS, OUTBOX, AUDIT & SECURITY EVENTS
-- ============================================================================

CREATE TABLE notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_email TEXT NOT NULL,
    user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    channel         TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'in_app')),
    template_key    TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'suppressed')),
    provider_msg_id TEXT,
    idempotency_key TEXT NOT NULL UNIQUE,
    sent_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE outbox_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type      TEXT NOT NULL,
    aggregate_type  TEXT NOT NULL,
    aggregate_id    UUID,
    payload         JSONB NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'done', 'dead_letter')),
    attempts        INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    max_attempts    INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_error      TEXT,
    locked_at       TIMESTAMPTZ,
    processed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_outbox_pending ON outbox_events(next_attempt_at, created_at) WHERE status = 'pending';

CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id        UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role      TEXT,
    action          TEXT NOT NULL,
    resource_type   TEXT NOT NULL,
    resource_id     TEXT,
    request_id      TEXT,
    result          TEXT NOT NULL CHECK (result IN ('success', 'failure', 'denied')),
    ip_address      TEXT,
    metadata_redacted JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_logs_time ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_id, created_at DESC) WHERE actor_id IS NOT NULL;
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);

CREATE TABLE security_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    severity        TEXT NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
    event_type      TEXT NOT NULL,
    user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    ip_address      TEXT,
    request_id      TEXT,
    details_redacted JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_security_events_severity ON security_events(severity, created_at DESC);

CREATE TABLE platform_settings (
    key             TEXT PRIMARY KEY,
    value           JSONB NOT NULL,
    description     TEXT NOT NULL,
    updated_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
