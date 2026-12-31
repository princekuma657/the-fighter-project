# FIGHTFOR — Nonprofit Boxing Equipment Sponsorship Platform

Modular-monolith platform supporting financially disadvantaged boxing athletes in India (INR-only at launch).
`FIGHTFOR` is a temporary, centrally configurable brand name stored in configuration and `platform_settings`.

## Architecture

```
Public Browser → Cloudflare Edge → Next.js App Router & Same-Origin Allowlisted BFF
                                 → Private Rust Axum Backend → PostgreSQL 18 / Redis / Object Storage
```

- **Frontend**: `frontend/` — Next.js 16, React 19, TypeScript (strict), Tailwind CSS 4, Radix UI, Lucide icons.
- **Backend**: `backend/` — Rust workspace (`domain`, `application`, `infrastructure`, `api`, `worker`) with `#![forbid(unsafe_code)]` on all application-owned crates.
- **Database**: `backend/migrations/` — Normalized PostgreSQL schema (45+ tables), append-only ledger & audit triggers, deferred double-entry balance trigger, and RLS policies.
- **Docs**: See `docs/` for architecture, threat model, authorization matrix, database design, payment flow, financial ledger, advertising policy, privacy design, security controls, deployment, incident response, disaster recovery, and release checklist.

## Launch Gates

- Live payments remain **disabled by default** (`LIVE_PAYMENTS_ENABLED=false`, `PAYMENTS_MODE=sandbox`).
- International donations remain **disabled** (INR only, `donor_country = 'IN'`).
- Advertising (Google AdSense) remains **disabled by default** behind a global kill switch and approval gate.
- Zero fabricated fighter profiles, donation statistics, or legal/80G registrations are seeded.

## Quick Start (Local Development)

1. Copy `env.example.txt` to `.env` and fill in generated secrets (never commit `.env`).
2. Start PostgreSQL 18 and apply migrations:
   `cargo run --manifest-path backend/Cargo.toml --bin fightfor-api -- migrate`
3. Bootstrap the first `SUPER_ADMIN` (MFA enrollment mandatory on first login):
   Set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_PASSWORD` in environment, then run:
   `cargo run --manifest-path backend/Cargo.toml --bin fightfor-api -- bootstrap-admin`
4. Run API server (`serve`), background worker (`worker`), and Next.js frontend (`cd frontend && npm run dev`).
5. Or use `docker compose up --build` on any machine with Docker.
