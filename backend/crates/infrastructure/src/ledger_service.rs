use fightfor_application::generate_reference_code;
use fightfor_domain::{BalancedTransaction, DomainError, DomainResult};
use sqlx::{Postgres, Transaction};
use uuid::Uuid;

pub struct LedgerPostingMeta<'a> {
    pub idempotency_key: &'a str,
    pub tx_type: &'a str,
    pub description: &'a str,
    pub reference_type: &'a str,
    pub reference_id: Option<Uuid>,
    pub campaign_id: Option<Uuid>,
    pub reverses_tx_id: Option<Uuid>,
    pub posted_by: Option<Uuid>,
}

/// Inserts a strictly balanced double-entry transaction inside an existing SQL transaction.
/// PostgreSQL deferred triggers independently verify balance & entry count on COMMIT.
pub async fn post_balanced_transaction(
    tx: &mut Transaction<'_, Postgres>,
    meta: LedgerPostingMeta<'_>,
    balanced: &BalancedTransaction,
) -> DomainResult<Uuid> {
    // Check idempotency first.
    if let Some((existing_id,)) = sqlx::query_as::<_, (Uuid,)>(
        "SELECT id FROM ledger_transactions WHERE idempotency_key = $1",
    )
    .bind(meta.idempotency_key)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Ledger idempotency check failed: {e}")))?
    {
        return Ok(existing_id);
    }

    let tx_number = generate_reference_code("LTX");
    let (tx_id,): (Uuid,) = sqlx::query_as(
        r#"
        INSERT INTO ledger_transactions
            (tx_number, idempotency_key, tx_type, description, reference_type, reference_id, campaign_id, reverses_tx_id, currency, is_posted, posted_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'INR', TRUE, $9)
        RETURNING id
        "#,
    )
    .bind(&tx_number)
    .bind(meta.idempotency_key)
    .bind(meta.tx_type)
    .bind(meta.description)
    .bind(meta.reference_type)
    .bind(meta.reference_id)
    .bind(meta.campaign_id)
    .bind(meta.reverses_tx_id)
    .bind(meta.posted_by)
    .fetch_one(&mut **tx)
    .await
    .map_err(|e| DomainError::Internal(format!("Ledger tx insert failed: {e}")))?;

    for line in balanced.lines() {
        let (account_id,): (Uuid,) =
            sqlx::query_as("SELECT id FROM ledger_accounts WHERE code = $1 AND is_active = TRUE")
                .bind(line.account.as_str())
                .fetch_one(&mut **tx)
                .await
                .map_err(|e| DomainError::Internal(format!("Ledger account lookup failed: {e}")))?;

        sqlx::query(
            r#"
            INSERT INTO ledger_entries
                (transaction_id, account_id, campaign_id, debit_paise, credit_paise, memo)
            VALUES ($1, $2, $3, $4, $5, $6)
            "#,
        )
        .bind(tx_id)
        .bind(account_id)
        .bind(line.campaign_id)
        .bind(line.debit.as_i64())
        .bind(line.credit.as_i64())
        .bind(&line.memo)
        .execute(&mut **tx)
        .await
        .map_err(|e| DomainError::Internal(format!("Ledger entry insert failed: {e}")))?;
    }

    Ok(tx_id)
}
