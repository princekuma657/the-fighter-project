# Incident Response Playbooks

1. **Payment Discrepancy / Duplicate Capture:** Freeze the affected campaign (`PAUSED` / `DISPUTED`), inspect `payment_webhooks` and `reconciliation_records`, compare raw Razorpay settlement reports against `ledger_transactions`, post balanced reversal/adjustment only with dual control, document resolution.
2. **Account Compromise (Donor or Staff):** Revoke all active sessions (`UPDATE sessions SET revoked_at = now() WHERE user_id = $1`), force password reset, rotate MFA enrollment & recovery codes, inspect `audit_logs` and `security_events` for suspicious actions.
3. **Credential Leakage:** Rotate compromised secrets immediately (`MFA_ENCRYPTION_KEY_HEX` requires re-encrypting `mfa_credentials` / re-enrollment; rotate `RAZORPAY_WEBHOOK_SECRET`, `INTERNAL_BFF_SECRET`, DB password), audit access logs, issue security alert.
4. **Database Failure:** Stop writes, verify replication/backup integrity, restore from latest encrypted `pg_dump` custom-format backup into clean instance, verify ledger trial balance (`SUM(debits) = SUM(credits)`) before reopening traffic.
5. **Malicious File Upload:** Isolate affected storage key, mark `scan_status = 'quarantined'`, delete public copy, inspect `fighter_media`/`fighter_documents` audit trail, re-verify upload magic-byte filters.
6. **Advertisement Provider Compromise:** Immediately toggle `globalKillSwitch = true` / `ADS_GLOBAL_ENABLED = false` in platform settings and redeploy without ad CSP hosts.
7. **Unauthorized Access / IDOR Report:** Reproduce against isolated test account, patch authorization check + add regression test, audit `audit_logs` for impacted resource IDs, notify affected stakeholders per applicable privacy obligations.
8. **Financial Accounting Error:** Never mutate or delete posted ledger rows. Post balanced reversal/adjustment transaction referencing `reverses_tx_id`, attach evidence, require independent approval.
