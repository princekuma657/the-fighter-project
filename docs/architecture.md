# Architecture

## System Topology

```text
Public Browser
  → Cloudflare Edge (CDN + WAF + TLS Termination)
  → Next.js 16 App Router & Same-Origin Allowlisted BFF (/api/bff/*)
  → Private Rust Axum Modular Monolith (backend/crates/*)
  → PostgreSQL 18 / Redis / Object Storage (public + private buckets)
```

- **No Kubernetes, no unnecessary microservices.** Domain boundaries live inside a single Rust workspace (`domain`, `application`, `infrastructure`, `api`, `worker`).
- **Private Backend Boundary:** In production (`docker-compose.yml`), the Rust API only exposes port `8080` on `private_net`. Only the Next.js BFF calls it server-side via `BACKEND_INTERNAL_URL` (never `NEXT_PUBLIC_*`).
- **Webhook Ingress:** `POST /api/v1/webhooks/razorpay` is routed separately from browser CSRF origin enforcement and authenticated strictly via constant-time HMAC-SHA256 verification against the raw request body.
- **Explicit Allowlist BFF:** `frontend/src/app/api/bff/[...path]/route.ts` rejects any route/method not explicitly listed in `ALLOWLIST`.

## Dependency Direction

```text
domain  ←  application  ←  infrastructure  ←  api / worker
```

- `fightfor-domain`: zero HTTP, SQL, or runtime I/O dependencies. Holds integer `Paise`, `Currency`, `CampaignState`, `Role`/`Permission`, `BalancedTransaction`, magic-byte `sniff_file_type`, and validators.
- `fightfor-application`: configuration, crypto primitives (Argon2id, ChaCha20-Poly1305, HMAC-SHA256, RFC 6238 TOTP), and port traits (`PaymentProvider`, `EmailProvider`, `ObjectStorage`).
- `fightfor-infrastructure`: SQLx repositories, RLS session setter, Razorpay sandbox/live adapter, log email adapter, local separated public/private storage with JPEG EXIF stripping, transactional double-entry ledger service, and locked checkout/webhook engine.
- `fightfor-api`: Axum server, OpenAPI 3.1 endpoint, security headers, CSRF origin check, RBAC + MFA + reauth enforcement, CLI (`serve`, `migrate`, `bootstrap-admin`, `worker`).
- `fightfor-worker`: `SKIP LOCKED` outbox dispatcher with exponential backoff and stale funding-reservation expiry sweeper.

All five application-owned crates enforce `#![forbid(unsafe_code)]`.
