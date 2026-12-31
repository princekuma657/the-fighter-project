# Threat Model

## Key Assets
1. Donor financial records, emails, and receipts.
2. Private fighter verification documents, addresses, phone numbers, and minor guardian consents.
3. Staff credentials, TOTP MFA secrets, recovery codes, and session cookies.
4. Double-entry financial ledger integrity and campaign balances.
5. Payment webhook authenticity and idempotency.

## Threats & Mitigations

| Threat | Mitigation |
| --- | --- |
| Cross-account IDOR / BOLA (`/donor/donations/:id`, `/donor/receipts/:id`) | Scoped SQL (`donor_user_id = $2`), consistent `404` responses, plus PostgreSQL RLS defense-in-depth (`app.current_user_id`). |
| Privilege escalation / mass assignment on signup or profile update | `#[serde(deny_unknown_fields)]` on request DTOs; signup forces `DONOR` role exclusively; no public fighter/staff registration. |
| Staff account compromise | Mandatory TOTP MFA with ChaCha20-Poly1305 encrypted secrets, replay-step guard, hashed single-use recovery codes, session rotation on MFA, lockout after 5 failures, and reauth window for role/settings edits. |
| Payment spoofing / frontend-callback fraud | Frontend callback never marks donations paid. Capture requires HMAC-SHA256 raw-body signature verification, amount/currency match, and idempotent `(provider, provider_event_id)` insert. |
| Concurrent overfunding | PostgreSQL `FOR UPDATE OF c` row lock on `campaigns`, `funding_reservations`, DB `CHECK (verified_raised_paise + active_reserved_paise <= goal_paise)`, and late-capture reconciliation routing. |
| Ledger tampering / unbalanced postings | Integer minor units (`BIGINT` paise), `BalancedTransaction` domain check, deferred PostgreSQL `CONSTRAINT TRIGGER`, and append-only `BEFORE UPDATE OR DELETE` trigger. |
| Dual-control bypass (self-approved refund or PO) | Both Rust `can_approve_dual_control` and PostgreSQL `CHECK (approved_by <> requested_by)` enforce independent second approver. |
| SQL / XSS / CSV / Log / Header injection | Parameterized SQLx queries, allowlisted `ORDER BY`, React auto-escaping, `csv_safe_cell`, `sanitize_for_log`, and CRLF-rejecting email validator. |
| Malicious upload / path traversal / EXIF leak | Magic-byte sniffing (rejects SVG, HTML, PE/ELF, oversized PNG dimensions), `validate_storage_key`, separate public/private roots, JPEG APP1/EXIF stripping. |
| Guest token theft / enumeration | 256-bit opaque token, SHA-256 hash stored at rest, single-use exchange into scoped `HttpOnly` cookie, `Referrer-Policy: no-referrer`, zero ads/trackers on `/track`. |
| Ad script compromise on financial pages | Global kill switch + approval gate + strict route allowlist + baseline CSP excluding ad networks globally until approved. |
