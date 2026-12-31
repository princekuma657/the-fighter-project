use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{DomainError, DomainResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Role {
    Donor,
    ContentOperator,
    FighterVerifier,
    ProcurementOperator,
    FinanceAdmin,
    Auditor,
    SuperAdmin,
}

impl Role {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Donor => "DONOR",
            Self::ContentOperator => "CONTENT_OPERATOR",
            Self::FighterVerifier => "FIGHTER_VERIFIER",
            Self::ProcurementOperator => "PROCUREMENT_OPERATOR",
            Self::FinanceAdmin => "FINANCE_ADMIN",
            Self::Auditor => "AUDITOR",
            Self::SuperAdmin => "SUPER_ADMIN",
        }
    }

    pub fn is_staff(self) -> bool {
        !matches!(self, Self::Donor)
    }

    pub fn parse_code(code: &str) -> Option<Self> {
        match code {
            "DONOR" => Some(Self::Donor),
            "CONTENT_OPERATOR" => Some(Self::ContentOperator),
            "FIGHTER_VERIFIER" => Some(Self::FighterVerifier),
            "PROCUREMENT_OPERATOR" => Some(Self::ProcurementOperator),
            "FINANCE_ADMIN" => Some(Self::FinanceAdmin),
            "AUDITOR" => Some(Self::Auditor),
            "SUPER_ADMIN" => Some(Self::SuperAdmin),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Permission {
    FightersReadAdmin,
    FightersWrite,
    FightersVerify,
    FightersPublish,
    FightersDocumentsRead,
    CampaignsReadAdmin,
    CampaignsWrite,
    CampaignsTransition,
    DonationsReadAdmin,
    PaymentsReadAdmin,
    LedgerRead,
    LedgerAdjust,
    RefundsRequest,
    RefundsApprove,
    ReconciliationManage,
    VendorsManage,
    ProcurementWrite,
    ProcurementApprove,
    DeliveryConfirm,
    ContentManage,
    AdsManage,
    AdsRevenueWrite,
    AuditRead,
    ReportsExport,
    DonorsReadAdmin,
    StaffManage,
    SettingsManage,
}

impl Permission {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::FightersReadAdmin => "fighters.read_admin",
            Self::FightersWrite => "fighters.write",
            Self::FightersVerify => "fighters.verify",
            Self::FightersPublish => "fighters.publish",
            Self::FightersDocumentsRead => "fighters.documents.read",
            Self::CampaignsReadAdmin => "campaigns.read_admin",
            Self::CampaignsWrite => "campaigns.write",
            Self::CampaignsTransition => "campaigns.transition",
            Self::DonationsReadAdmin => "donations.read_admin",
            Self::PaymentsReadAdmin => "payments.read_admin",
            Self::LedgerRead => "ledger.read",
            Self::LedgerAdjust => "ledger.adjust",
            Self::RefundsRequest => "refunds.request",
            Self::RefundsApprove => "refunds.approve",
            Self::ReconciliationManage => "reconciliation.manage",
            Self::VendorsManage => "vendors.manage",
            Self::ProcurementWrite => "procurement.write",
            Self::ProcurementApprove => "procurement.approve",
            Self::DeliveryConfirm => "delivery.confirm",
            Self::ContentManage => "content.manage",
            Self::AdsManage => "ads.manage",
            Self::AdsRevenueWrite => "ads.revenue.write",
            Self::AuditRead => "audit.read",
            Self::ReportsExport => "reports.export",
            Self::DonorsReadAdmin => "donors.read_admin",
            Self::StaffManage => "staff.manage",
            Self::SettingsManage => "settings.manage",
        }
    }
}

/// Evaluates whether a set of roles grants a specific permission.
/// Matches `0002_seed_reference_data.sql` exactly (deny by default).
pub fn role_has_permission(role: Role, permission: Permission) -> bool {
    match role {
        Role::Donor => false,
        Role::ContentOperator => matches!(
            permission,
            Permission::FightersReadAdmin
                | Permission::FightersWrite
                | Permission::CampaignsReadAdmin
                | Permission::CampaignsWrite
                | Permission::ContentManage
        ),
        Role::FighterVerifier => matches!(
            permission,
            Permission::FightersReadAdmin
                | Permission::FightersVerify
                | Permission::FightersPublish
                | Permission::FightersDocumentsRead
                | Permission::CampaignsReadAdmin
                | Permission::CampaignsTransition
                | Permission::AuditRead
        ),
        Role::ProcurementOperator => matches!(
            permission,
            Permission::FightersReadAdmin
                | Permission::CampaignsReadAdmin
                | Permission::CampaignsTransition
                | Permission::VendorsManage
                | Permission::ProcurementWrite
                | Permission::DeliveryConfirm
        ),
        Role::FinanceAdmin => matches!(
            permission,
            Permission::FightersReadAdmin
                | Permission::CampaignsReadAdmin
                | Permission::DonationsReadAdmin
                | Permission::PaymentsReadAdmin
                | Permission::LedgerRead
                | Permission::LedgerAdjust
                | Permission::RefundsRequest
                | Permission::RefundsApprove
                | Permission::ReconciliationManage
                | Permission::ProcurementApprove
                | Permission::AdsRevenueWrite
                | Permission::ReportsExport
                | Permission::DonorsReadAdmin
                | Permission::AuditRead
        ),
        Role::Auditor => matches!(
            permission,
            Permission::FightersReadAdmin
                | Permission::CampaignsReadAdmin
                | Permission::DonationsReadAdmin
                | Permission::PaymentsReadAdmin
                | Permission::LedgerRead
                | Permission::ReportsExport
                | Permission::AuditRead
        ),
        Role::SuperAdmin => true,
    }
}

/// Dual-control enforcement: requesters can NEVER approve their own high-risk financial action.
pub fn can_approve_dual_control(requested_by: Uuid, approver_id: Uuid) -> DomainResult<()> {
    if requested_by == approver_id {
        return Err(DomainError::DualControlRequired(
            "An independent second authorized administrator must approve this action.".to_string(),
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn donor_and_operator_isolation() {
        assert!(!role_has_permission(
            Role::Donor,
            Permission::FightersReadAdmin
        ));
        assert!(!role_has_permission(
            Role::ContentOperator,
            Permission::LedgerRead
        ));
        assert!(!role_has_permission(
            Role::ContentOperator,
            Permission::RefundsApprove
        ));
        assert!(!role_has_permission(
            Role::Auditor,
            Permission::LedgerAdjust
        ));
        assert!(role_has_permission(Role::Auditor, Permission::LedgerRead));
        assert!(role_has_permission(
            Role::FinanceAdmin,
            Permission::RefundsApprove
        ));
        assert!(!role_has_permission(
            Role::FinanceAdmin,
            Permission::StaffManage
        ));
    }

    #[test]
    fn dual_control_blocks_self_approval() {
        let u1 = Uuid::new_v4();
        let u2 = Uuid::new_v4();
        assert!(can_approve_dual_control(u1, u1).is_err());
        assert!(can_approve_dual_control(u1, u2).is_ok());
    }
}
