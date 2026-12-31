-- Immutable ledger & audit triggers + defense-in-depth PostgreSQL Row-Level Security (RLS).

-- ============================================================================
-- 1. APPEND-ONLY ENFORCEMENT FOR FINANCIAL LEDGER, AUDIT LOGS & STATE EVENTS
-- ============================================================================

CREATE OR REPLACE FUNCTION forbid_row_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Table % is append-only; use reversal or adjustment entries instead.', TG_TABLE_NAME
        USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER trg_ledger_entries_no_update
    BEFORE UPDATE OR DELETE ON ledger_entries
    FOR EACH ROW EXECUTE FUNCTION forbid_row_mutation();

CREATE TRIGGER trg_ledger_transactions_no_update
    BEFORE UPDATE OR DELETE ON ledger_transactions
    FOR EACH ROW EXECUTE FUNCTION forbid_row_mutation();

CREATE TRIGGER trg_audit_logs_no_update
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION forbid_row_mutation();

CREATE TRIGGER trg_campaign_state_events_no_update
    BEFORE UPDATE OR DELETE ON campaign_state_events
    FOR EACH ROW EXECUTE FUNCTION forbid_row_mutation();

-- Enforce balanced double-entry transactions at COMMIT time (DEFERRABLE INITIALLY DEFERRED)
CREATE OR REPLACE FUNCTION check_ledger_transaction_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_tx_id UUID;
    v_debits BIGINT;
    v_credits BIGINT;
    v_count BIGINT;
BEGIN
    IF TG_TABLE_NAME = 'ledger_entries' THEN
        v_tx_id := NEW.transaction_id;
    ELSE
        v_tx_id := NEW.id;
    END IF;
    SELECT COALESCE(SUM(debit_paise), 0), COALESCE(SUM(credit_paise), 0), COUNT(*)
      INTO v_debits, v_credits, v_count
      FROM ledger_entries
     WHERE transaction_id = v_tx_id;

    IF v_count < 2 THEN
        RAISE EXCEPTION 'Ledger transaction % must have at least 2 entries (found %).', v_tx_id, v_count
            USING ERRCODE = '23514';
    END IF;

    IF v_debits <> v_credits OR v_debits <= 0 THEN
        RAISE EXCEPTION 'Ledger transaction % is unbalanced: debits=% credits=%', v_tx_id, v_debits, v_credits
            USING ERRCODE = '23514';
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_ledger_entry_balanced
    AFTER INSERT ON ledger_entries
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION check_ledger_transaction_balanced();

CREATE CONSTRAINT TRIGGER trg_ledger_tx_has_entries
    AFTER INSERT ON ledger_transactions
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION check_ledger_transaction_balanced();

-- ============================================================================
-- 2. UPDATED_AT TIMESTAMP HELPER
-- ============================================================================

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_fighters_updated BEFORE UPDATE ON fighters FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_campaigns_updated BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_donations_updated BEFORE UPDATE ON donations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payment_orders_updated BEFORE UPDATE ON payment_orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payment_tx_updated BEFORE UPDATE ON payment_transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_refunds_updated BEFORE UPDATE ON refunds FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_vendors_updated BEFORE UPDATE ON vendors FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_purchase_orders_updated BEFORE UPDATE ON purchase_orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_shipments_updated BEFORE UPDATE ON shipments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_stories_updated BEFORE UPDATE ON stories FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 3. ROW-LEVEL SECURITY (DEFENSE IN DEPTH)
-- Context variables set per transaction by the backend via set_config(..., true):
--   app.current_user_id : UUID string of authenticated user, or ''
--   app.is_staff_context: 'true' only for authorized server-side admin/worker operations
--   app.guest_donation_id: UUID string when serving an authorized guest tracking session
-- Note: superuser bypasses RLS; application runtime MUST connect using a non-superuser role.
-- ============================================================================

ALTER TABLE donations ENABLE ROW LEVEL SECURITY;
CREATE POLICY donations_isolation ON donations
    USING (
        current_setting('app.is_staff_context', true) = 'true'
        OR (donor_user_id IS NOT NULL AND donor_user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        OR id::text = NULLIF(current_setting('app.guest_donation_id', true), '')
    )
    WITH CHECK (
        current_setting('app.is_staff_context', true) = 'true'
        OR (donor_user_id IS NOT NULL AND donor_user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
        OR is_guest = TRUE
    );

ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY receipts_isolation ON receipts
    USING (
        current_setting('app.is_staff_context', true) = 'true'
        OR EXISTS (
            SELECT 1 FROM donations d
            WHERE d.id = receipts.donation_id
              AND (
                  (d.donor_user_id IS NOT NULL AND d.donor_user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
                  OR d.id::text = NULLIF(current_setting('app.guest_donation_id', true), '')
              )
        )
    )
    WITH CHECK (current_setting('app.is_staff_context', true) = 'true');

ALTER TABLE fighter_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY fighter_documents_staff_only ON fighter_documents
    USING (current_setting('app.is_staff_context', true) = 'true')
    WITH CHECK (current_setting('app.is_staff_context', true) = 'true');

ALTER TABLE mfa_credentials ENABLE ROW LEVEL SECURITY;
CREATE POLICY mfa_owner_or_staff ON mfa_credentials
    USING (
        current_setting('app.is_staff_context', true) = 'true'
        OR user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    )
    WITH CHECK (
        current_setting('app.is_staff_context', true) = 'true'
        OR user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    );

ALTER TABLE recovery_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY recovery_owner_or_staff ON recovery_codes
    USING (
        current_setting('app.is_staff_context', true) = 'true'
        OR user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    )
    WITH CHECK (
        current_setting('app.is_staff_context', true) = 'true'
        OR user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    );
