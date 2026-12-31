# Security Controls (OWASP ASVS / API Security Mapping)

- **Authentication & Sessions:** Argon2id (configurable memory/iterations/parallelism, random salt), opaque 256-bit server-side sessions hashed with SHA-256 at rest, `HttpOnly`, `SameSite=Lax`, `Secure` in production, session rotation on login/MFA, revocation on logout & password reset, lockout after 5 consecutive failures, timing-equalized dummy Argon2 verification against account enumeration.
- **Mandatory Staff MFA:** TOTP (RFC 6238) secrets encrypted at rest with ChaCha20-Poly1305 (`MFA_ENCRYPTION_KEY_HEX`), replay-step tracking, 10 Argon2id-hashed single-use recovery codes, staff blocked from all `/api/v1/admin/*` endpoints until `mfa_verified = TRUE`.
- **Access Control:** Deny-by-default granular RBAC (`Role`/`Permission`), object-level SQL scoping, consistent `404` on cross-account lookups, PostgreSQL RLS defense-in-depth, `#[serde(deny_unknown_fields)]` preventing mass assignment.
- **Injection & Request Hardening:** Parameterized SQLx queries, allowlisted dynamic `ORDER BY`, strict slug/email/ad-ID/storage-key validators, `csv_safe_cell` formula-injection neutralization, `Origin` CSRF middleware, body-size limits (`2 MiB` JSON, `10 MiB` multipart), request timeouts, security headers (`nosniff`, `DENY`, `no-referrer`, strict API CSP), panic catcher.
- **Rust Memory Safety:** `#![forbid(unsafe_code)]` declared in all 5 application-owned crates. (Note: this governs application crates only; it does not claim third-party crates contain zero unsafe code.)
- **Known Limitations (Local Dev Environment):**
  - Malware scanning of uploaded files currently records `scan_status = 'unavailable'` until ClamAV or equivalent scanner is integrated in deployment.
  - Redis rate limiter falls back to bounded in-memory sliding-window limiter locally; connect Redis for multi-instance production deployments.
  - Production PostgreSQL TLS (`sqlx` `tls-rustls` feature + `sslmode=require`) and live Razorpay/Resend HTTPS clients must be enabled in production builds.
