use uuid::Uuid;

use crate::error::{DomainError, DomainResult};
use crate::money::Paise;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LedgerAccountCode {
    CashBank,
    RestrictedBank,
    GatewayClearing,
    AdReceivables,
    RestrictedLiability,
    RefundsPayable,
    UnrestrictedNet,
    DonationsRestricted,
    OperatingIncome,
    AdRevenue,
    EquipmentProcurement,
    DeliveryExpense,
    PaymentFees,
    HostingExpense,
    AdminExpense,
    RefundContra,
}

impl LedgerAccountCode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::CashBank => "1000-CASH_BANK",
            Self::RestrictedBank => "1010-RESTRICTED_BANK",
            Self::GatewayClearing => "1020-GATEWAY_CLEARING",
            Self::AdReceivables => "1100-AD_RECEIVABLES",
            Self::RestrictedLiability => "2000-RESTRICTED_LIABILITY",
            Self::RefundsPayable => "2100-REFUNDS_PAYABLE",
            Self::UnrestrictedNet => "3000-UNRESTRICTED_NET",
            Self::DonationsRestricted => "4000-DONATIONS_RESTRICTED",
            Self::OperatingIncome => "4100-OPERATING_INCOME",
            Self::AdRevenue => "4200-AD_REVENUE",
            Self::EquipmentProcurement => "5000-EQUIPMENT_PROCUREMENT",
            Self::DeliveryExpense => "5100-DELIVERY_EXPENSE",
            Self::PaymentFees => "5200-PAYMENT_FEES",
            Self::HostingExpense => "5300-HOSTING_EXPENSE",
            Self::AdminExpense => "5400-ADMIN_EXPENSE",
            Self::RefundContra => "5500-REFUND_CONTRA",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LedgerLine {
    pub account: LedgerAccountCode,
    pub campaign_id: Option<Uuid>,
    pub debit: Paise,
    pub credit: Paise,
    pub memo: String,
}

impl LedgerLine {
    pub fn debit(
        account: LedgerAccountCode,
        amount: Paise,
        campaign_id: Option<Uuid>,
        memo: impl Into<String>,
    ) -> DomainResult<Self> {
        if amount.as_i64() <= 0 {
            return Err(DomainError::Validation(
                "Ledger debit must be strictly positive.".to_string(),
            ));
        }
        Ok(Self {
            account,
            campaign_id,
            debit: amount,
            credit: Paise::ZERO,
            memo: memo.into(),
        })
    }

    pub fn credit(
        account: LedgerAccountCode,
        amount: Paise,
        campaign_id: Option<Uuid>,
        memo: impl Into<String>,
    ) -> DomainResult<Self> {
        if amount.as_i64() <= 0 {
            return Err(DomainError::Validation(
                "Ledger credit must be strictly positive.".to_string(),
            ));
        }
        Ok(Self {
            account,
            campaign_id,
            debit: Paise::ZERO,
            credit: amount,
            memo: memo.into(),
        })
    }
}

/// A validated, balanced double-entry transaction invariant.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BalancedTransaction {
    lines: Vec<LedgerLine>,
    total_paise: Paise,
}

impl BalancedTransaction {
    pub fn new(lines: Vec<LedgerLine>) -> DomainResult<Self> {
        if lines.len() < 2 {
            return Err(DomainError::Validation(
                "A double-entry ledger transaction requires at least 2 entries.".to_string(),
            ));
        }

        let mut total_debit = Paise::ZERO;
        let mut total_credit = Paise::ZERO;

        for line in &lines {
            let d = line.debit.as_i64();
            let c = line.credit.as_i64();
            if (d > 0 && c > 0) || (d == 0 && c == 0) {
                return Err(DomainError::Validation(
                    "Each ledger entry must carry exactly one positive debit or credit."
                        .to_string(),
                ));
            }
            total_debit = total_debit.checked_add(line.debit)?;
            total_credit = total_credit.checked_add(line.credit)?;
        }

        if total_debit != total_credit || total_debit.as_i64() <= 0 {
            return Err(DomainError::Validation(format!(
                "Unbalanced ledger transaction: debits={} credits={}",
                total_debit.as_i64(),
                total_credit.as_i64()
            )));
        }

        Ok(Self {
            lines,
            total_paise: total_debit,
        })
    }

    pub fn lines(&self) -> &[LedgerLine] {
        &self.lines
    }

    pub fn total_paise(&self) -> Paise {
        self.total_paise
    }

    /// Standard posting for a verified captured charitable donation (restricted).
    pub fn donation_captured(
        campaign_id: Uuid,
        gross: Paise,
        fee: Paise,
        memo: &str,
    ) -> DomainResult<Self> {
        let net = gross.checked_sub(fee)?;
        let mut lines = Vec::with_capacity(3);
        lines.push(LedgerLine::debit(
            LedgerAccountCode::GatewayClearing,
            net,
            Some(campaign_id),
            memo,
        )?);
        if fee.as_i64() > 0 {
            lines.push(LedgerLine::debit(
                LedgerAccountCode::PaymentFees,
                fee,
                Some(campaign_id),
                "Gateway processing charge",
            )?);
        }
        lines.push(LedgerLine::credit(
            LedgerAccountCode::DonationsRestricted,
            gross,
            Some(campaign_id),
            memo,
        )?);
        Self::new(lines)
    }

    /// Standard posting for a verified equipment purchase & delivery charge.
    pub fn equipment_purchase(
        campaign_id: Uuid,
        equipment: Paise,
        delivery: Paise,
        memo: &str,
    ) -> DomainResult<Self> {
        let total = equipment.checked_add(delivery)?;
        let mut lines = Vec::with_capacity(3);
        lines.push(LedgerLine::debit(
            LedgerAccountCode::EquipmentProcurement,
            equipment,
            Some(campaign_id),
            memo,
        )?);
        if delivery.as_i64() > 0 {
            lines.push(LedgerLine::debit(
                LedgerAccountCode::DeliveryExpense,
                delivery,
                Some(campaign_id),
                "Logistics & delivery",
            )?);
        }
        lines.push(LedgerLine::credit(
            LedgerAccountCode::RestrictedBank,
            total,
            Some(campaign_id),
            memo,
        )?);
        Self::new(lines)
    }

    /// Standard posting for advertising revenue (strictly separated from charitable donations).
    pub fn ad_revenue_received(amount: Paise, memo: &str) -> DomainResult<Self> {
        Self::new(vec![
            LedgerLine::debit(LedgerAccountCode::CashBank, amount, None, memo)?,
            LedgerLine::credit(LedgerAccountCode::AdRevenue, amount, None, memo)?,
        ])
    }

    /// Standard posting for a processed refund.
    pub fn refund_processed(campaign_id: Uuid, amount: Paise, memo: &str) -> DomainResult<Self> {
        Self::new(vec![
            LedgerLine::debit(
                LedgerAccountCode::RefundContra,
                amount,
                Some(campaign_id),
                memo,
            )?,
            LedgerLine::credit(
                LedgerAccountCode::RestrictedBank,
                amount,
                Some(campaign_id),
                memo,
            )?,
        ])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn donation_with_fee_balances() {
        let tx = BalancedTransaction::donation_captured(
            Uuid::new_v4(),
            Paise::from_positive(100_000).unwrap(),
            Paise::from_positive(2_360).unwrap(),
            "test donation",
        )
        .unwrap();
        assert_eq!(tx.total_paise().as_i64(), 100_000);
        assert_eq!(tx.lines().len(), 3);
    }

    #[test]
    fn rejects_unbalanced_transaction() {
        let l1 = LedgerLine::debit(
            LedgerAccountCode::CashBank,
            Paise::from_positive(100).unwrap(),
            None,
            "d",
        )
        .unwrap();
        let l2 = LedgerLine::credit(
            LedgerAccountCode::AdRevenue,
            Paise::from_positive(99).unwrap(),
            None,
            "c",
        )
        .unwrap();
        assert!(BalancedTransaction::new(vec![l1, l2]).is_err());
    }

    #[test]
    fn ad_revenue_never_touches_restricted_donations() {
        let tx = BalancedTransaction::ad_revenue_received(
            Paise::from_positive(50_000).unwrap(),
            "AdSense payout",
        )
        .unwrap();
        assert!(
            tx.lines()
                .iter()
                .all(|l| l.account != LedgerAccountCode::DonationsRestricted)
        );
    }
}
