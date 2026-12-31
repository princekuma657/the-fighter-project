# Privacy & Data Protection

- **Data Minimization:** Only fields required for receipt issuance, safeguarding, or procurement are collected.
- **Public/Private Separation:** Fighter private fields (`private_full_legal_name`, `private_address`, `private_phone`, `private_coach_contact`, `private_birth_year`) are never selected in public DTO queries.
- **Verification Documents:** Stored separately in private object storage (`STORAGE_PRIVATE_DIR` locally; private R2 bucket in production) and streamed strictly through RBAC-protected `GET /api/v1/admin/documents/:doc_id/download` with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Minor Safeguarding:** Minor fighter profiles (`is_minor = TRUE`) require explicit `minor_guardian` consent record (`guardian_name` and `guardian_relation` enforced by PostgreSQL CHECK constraint) and `guardian_consent_verified = TRUE` before approval.
- **EXIF Stripping:** Uploaded JPEG media strips APP1 (EXIF/GPS/XMP), APP13 (IPTC), and comment segments before storing in public storage.
- **Deletion Requests:** Donors can submit `POST /api/v1/donor/account/delete-request`. Personal profile deletion is queued while legally required financial ledger and receipt history is retained.
- **Guest Tracking Privacy:** `Referrer-Policy: no-referrer`, `Cache-Control: no-store, private`, `X-Robots-Tag: noindex, nofollow`, zero ads.
