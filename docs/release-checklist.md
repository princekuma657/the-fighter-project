# Release Readiness Checklist

Platform **MUST NOT** launch with real funds until every release blocker below is verified `PASS`:

- [ ] Cross-account IDOR / BOLA automated tests pass against real PostgreSQL with non-superuser role (`RLS` active).
- [ ] Unauthorized administrative access blocked (unauthenticated, donor, and staff-without-MFA all rejected).
- [ ] Mandatory staff MFA enabled for every privileged account; second authorized approver configured for dual control.
- [ ] SQL injection, XSS, CSRF, mass-assignment, upload, and path-traversal regression tests pass.
- [ ] Payment webhook HMAC-SHA256 verification and idempotency tests pass; frontend callback cannot mark paid.
- [ ] Concurrent checkout row-lock tests verify zero uncontrolled overfunding and safe late-capture reconciliation.
- [ ] Ledger double-entry balance and append-only mutation blockers verified in PostgreSQL.
- [ ] Refund accounting and dual-control checks (`approved_by <> requested_by`) verified.
- [ ] Private verification documents inaccessible from public URLs or unauthorized roles.
- [ ] Zero hardcoded secrets (`Gitleaks` clean), `cargo-audit` / `npm audit` reviewed.
- [ ] Backup creation and clean restore verified with `pg_dump` / `pg_restore`.
- [ ] Playwright E2E suite passes desktop + mobile (keyboard focus, empty states, ad restriction checks).
- [ ] Legal entity registration, nonprofit compliance posture, domestic tax guidance, and Razorpay KYC onboarding completed before setting `LIVE_PAYMENTS_ENABLED=true`.
- [ ] Separate optional gate: Google AdSense approval and route-scoped CSP completed before enabling ads.
