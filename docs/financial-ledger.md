# Financial Ledger

All money is stored strictly as `BIGINT` integer minor units (INR paise). Floating-point arithmetic is prohibited in both Rust and PostgreSQL.

## Chart of Accounts

| Code | Account | Type | Normal | Restricted |
| --- | --- | --- | --- | :---: |
| `1000-CASH_BANK` | Operating Bank Account | Asset | Debit | No |
| `1010-RESTRICTED_BANK` | Restricted Donation Bank Account | Asset | Debit | Yes |
| `1020-GATEWAY_CLEARING` | Payment Gateway Settlement Clearing | Asset | Debit | Yes |
| `1100-AD_RECEIVABLES` | Advertising Receivables | Asset | Debit | No |
| `2000-RESTRICTED_LIABILITY` | Restricted Equipment Campaign Funds | Liability | Credit | Yes |
| `2100-REFUNDS_PAYABLE` | Pending Donor Refunds Payable | Liability | Credit | Yes |
| `3000-UNRESTRICTED_NET` | Unrestricted Operating Net Assets | Equity | Credit | No |
| `4000-DONATIONS_RESTRICTED` | Restricted Charitable Donations | Income | Credit | Yes |
| `4100-OPERATING_INCOME` | Unrestricted Operating Income | Income | Credit | No |
| `4200-AD_REVENUE` | Advertising Revenue (Non-Donation) | Income | Credit | No |
| `5000-EQUIPMENT_PROCUREMENT` | Equipment Procurement Expenditure | Expense | Debit | Yes |
| `5100-DELIVERY_EXPENSE` | Equipment Delivery & Logistics | Expense | Debit | Yes |
| `5200-PAYMENT_FEES` | Payment Processing Charges | Expense | Debit | No |
| `5300-HOSTING_EXPENSE` | Hosting & Infrastructure | Expense | Debit | No |
| `5400-ADMIN_EXPENSE` | Administrative & Compliance | Expense | Debit | No |
| `5500-REFUND_CONTRA` | Donation Refunds & Chargebacks | Expense | Debit | Yes |

## Invariants
- Every transaction has `>= 2` lines, strictly positive single-sided debit or credit per line, and `SUM(debit_paise) == SUM(credit_paise)`.
- Posted entries and transactions are append-only (`forbid_row_mutation()` trigger). Corrections use reversal/adjustment transactions.
- Advertising revenue (`4200-AD_REVENUE`) is completely isolated from charitable donations (`4000-DONATIONS_RESTRICTED`). Estimated ad revenue is never posted as received cash.
- Dual-control approval (`approved_by <> requested_by`) governs refunds and purchase orders.
