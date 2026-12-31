# Authorization Matrix

| Capability | DONOR | CONTENT_OP | FIGHTER_VERIFIER | PROCUREMENT_OP | FINANCE_ADMIN | AUDITOR | SUPER_ADMIN |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Browse published fighters & transparency | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Manage own donations, receipts, sessions | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Admin console access (requires `mfa_verified=true`) | No | Yes | Yes | Yes | Yes | Yes | Yes |
| Create/edit draft fighters & media (`fighters.write`) | No | Yes | No | No | No | No | Yes |
| Verify fighters & consents (`fighters.verify`) | No | No | Yes | No | No | No | Yes |
| Publish/archive verified fighters (`fighters.publish`) | No | No | Yes | No | No | No | Yes |
| Download private fighter docs (`fighters.documents.read`) | No | No | Yes | No | No | No | Yes |
| Transition campaign state (`campaigns.transition`) | No | No | Yes | Yes | No | No | Yes |
| View ledger & export CSV (`ledger.read` / `reports.export`) | No | No | No | No | Yes | Yes | Yes |
| Request refund (`refunds.request`) | No | No | No | No | Yes | No | Yes |
| Approve refund — dual control (`refunds.approve`) | No | No | No | No | Yes* | No | Yes* |
| Create vendors & POs (`vendors.manage` / `procurement.write`) | No | No | No | Yes | No | No | Yes |
| Approve PO — dual control (`procurement.approve`) | No | No | No | No | Yes* | No | Yes* |
| Confirm delivery proof (`delivery.confirm`) | No | No | No | Yes | No | No | Yes |
| Manage ads config / record ad revenue | No | No | No | No | Rev only | No | Yes |
| View audit logs & security events (`audit.read`) | No | No | Yes | No | Yes | Yes | Yes |
| Assign staff roles / edit compliance settings (requires reauth) | No | No | No | No | No | No | Yes |

\* Cannot approve their own request (`requested_by <> approved_by` enforced in Rust and PostgreSQL).
