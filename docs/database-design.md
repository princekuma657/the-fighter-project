# Database Design

Migrations live in `backend/migrations/`:

1. `0001_initial_schema.sql`: Full normalized schema across 8 domains (Identity/RBAC, Fighters/Safeguarding, Equipment/Campaigns, Donations/Payments/Receipts/Reconciliation, Double-Entry Ledger, Procurement/Delivery, Content/Ads, Operations/Outbox/Audit).
2. `0002_seed_reference_data.sql`: Roles, granular permissions, role-permission mappings, equipment taxonomy, 16-account nonprofit chart of accounts, disabled ad providers/placements, default platform settings, and policy pages. **Zero fabricated fighters, donations, or financial figures are seeded.**
3. `0003_rls_and_ledger_guards.sql`:
   - `forbid_row_mutation()` trigger blocking `UPDATE` and `DELETE` on `ledger_entries`, `ledger_transactions`, `audit_logs`, and `campaign_state_events`.
   - `check_ledger_transaction_balanced()` `DEFERRABLE INITIALLY DEFERRED` constraint trigger on both `ledger_entries` and `ledger_transactions` requiring `>= 2` entries and `SUM(debit_paise) = SUM(credit_paise) > 0`.
   - `updated_at` triggers.
   - Defense-in-depth PostgreSQL Row-Level Security (`RLS`) policies on `donations`, `receipts`, `fighter_documents`, `mfa_credentials`, and `recovery_codes`.

Role separation (`scripts/setup_db_roles.sql`) defines `fightfor_app` (non-superuser runtime role required for RLS enforcement) and `fightfor_readonly` (reporting).
