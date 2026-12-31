# Payment Flow

Launch mode is **India-only (`donor_country = 'IN'`), INR-only (`currency = 'INR'`), Sandbox-only (`LIVE_PAYMENTS_ENABLED=false`)**.

1. Donor submits `POST /api/v1/donations/checkout` (guest or authenticated) with client-generated `idempotency_key`.
2. Backend checks compliance gates (INR, India, terms/privacy accepted, min/max bounds).
3. Inside a PostgreSQL transaction, `SELECT ... FROM campaigns ... FOR UPDATE OF c` locks the campaign row.
4. Remaining balance = `goal_paise - (verified_raised_paise + active_reserved_paise)`. Overfunding requests fail with `409 overfunding_prevented`.
5. Creates `donations` (`pending`), `funding_reservations` (`active`, TTL 15 min), increments `active_reserved_paise`, calls `PaymentProvider::create_order`, creates `payment_orders`.
6. For guests, generates a 256-bit `exchange_token` (SHA-256 hash stored in `guest_access_credentials`), returned once for exchange via `POST /api/v1/guest/exchange` into a scoped `HttpOnly` `ff_guest` cookie.
7. Only server-verified webhooks (`POST /api/v1/webhooks/razorpay`) carrying a valid constant-time HMAC-SHA256 `X-Razorpay-Signature` mark donations paid:
   - Deduplicates `(provider, provider_event_id)` in `payment_webhooks`.
   - Validates amount matches `payment_orders.amount_paise` and currency is `INR`; mismatches route to `reconciliation_records`.
   - Converts active reservation; if reservation expired and late capture would exceed goal, posts cash to ledger and flags `reconciliation_required` for refund review instead of silently overfunding.
   - Posts balanced `donation_captured` double-entry ledger transaction.
   - Advances campaign `PUBLISHED → FUNDING → FUNDED` with immutable `campaign_state_events`.
   - Issues ordinary non-tax acknowledgment receipt (`is_tax_receipt = FALSE`).
8. Background worker sweeps expired active reservations and releases campaign capacity.
