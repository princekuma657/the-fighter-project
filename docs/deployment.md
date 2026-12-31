# Deployment Guide

## Environments
Maintain separate `development`, `staging`, and `production` environments with distinct databases, object-storage buckets, webhook secrets, MFA encryption keys, and Razorpay modes.

## Production Pre-Flight Checklist
1. Generate unique cryptographic secrets:
   - `MFA_ENCRYPTION_KEY_HEX` (64 hex chars / 32 random bytes)
   - `INTERNAL_BFF_SECRET` (>= 32 random bytes)
   - `RAZORPAY_WEBHOOK_SECRET` (>= 32 random bytes)
2. Set `APP_ENV=production` and `COOKIE_SECURE=true`. Startup validation in `AppConfig::validate()` fails closed if missing.
3. Configure PostgreSQL with `scripts/setup_db_roles.sql` so runtime connects as non-superuser `fightfor_app` (required for RLS enforcement) and enable TLS (`sslmode=require`).
4. Run migrations via `fightfor-api migrate`.
5. Bootstrap initial `SUPER_ADMIN` via `fightfor-api bootstrap-admin` using env vars, then immediately log in and enroll TOTP MFA. Configure a second authorized finance/super admin before approving refunds or purchase orders (dual control).
6. Keep `LIVE_PAYMENTS_ENABLED=false` and `PAYMENTS_MODE=sandbox` until nonprofit registration, bank account, tax posture, and Razorpay KYC onboarding are completed.
7. Keep `ADS_GLOBAL_ENABLED=false` and `ADS_GLOBAL_KILL_SWITCH=true` until Google AdSense approval is received and route-scoped CSP headers are enabled.
8. Place Cloudflare CDN/WAF in front of Next.js (`frontend:3000`). Do NOT expose `backend:8080`, `postgres:5432`, or `redis:6379` to the public internet.
9. Run `fightfor-api worker` as a supervised background service for outbox email delivery and expired reservation cleanup.
