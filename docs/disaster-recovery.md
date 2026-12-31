# Disaster Recovery

## Backup Procedure
- Linux/macOS: `scripts/backup_postgres.sh`
- Windows: `scripts/backup_postgres.ps1`
- Always encrypt backup artifacts (`age`, `GPG`, or cloud KMS) before off-site upload and restrict read access strictly to designated recovery operators.

## Restore Procedure
```bash
createdb fightfor_restore
pg_restore --no-owner --no-privileges --dbname="$RESTORE_DB_URL" backup.dump
psql "$RESTORE_DB_URL" -c "SELECT COALESCE(SUM(debit_paise),0) AS debits, COALESCE(SUM(credit_paise),0) AS credits FROM ledger_entries;"
```
Verify:
1. All migrations and triggers exist (`trg_ledger_entries_no_update`, `trg_ledger_entry_balanced`, `trg_audit_logs_no_update`).
2. `debits == credits` across `ledger_entries`.
3. Row counts match expected pre-backup snapshot.

## Recovery Objectives (Suggested Targets — Tune Per Hosting SLA)
- Target RPO: <= 15 minutes (using WAL archiving/PITR in managed PostgreSQL for production).
- Target RTO: <= 60 minutes (tested quarterly via clean restore drill).
