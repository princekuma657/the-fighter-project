use serde::{Deserialize, Serialize};
use std::str::FromStr;

use crate::error::{DomainError, DomainResult};
use crate::money::Paise;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CampaignState {
    Draft,
    Published,
    Funding,
    Funded,
    ProcurementPending,
    Purchased,
    Shipped,
    Delivered,
    Completed,
    Paused,
    Cancelled,
    RefundRequired,
    Disputed,
    Archived,
}

impl CampaignState {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Draft => "DRAFT",
            Self::Published => "PUBLISHED",
            Self::Funding => "FUNDING",
            Self::Funded => "FUNDED",
            Self::ProcurementPending => "PROCUREMENT_PENDING",
            Self::Purchased => "PURCHASED",
            Self::Shipped => "SHIPPED",
            Self::Delivered => "DELIVERED",
            Self::Completed => "COMPLETED",
            Self::Paused => "PAUSED",
            Self::Cancelled => "CANCELLED",
            Self::RefundRequired => "REFUND_REQUIRED",
            Self::Disputed => "DISPUTED",
            Self::Archived => "ARCHIVED",
        }
    }

    pub fn is_publicly_visible(self) -> bool {
        matches!(
            self,
            Self::Published
                | Self::Funding
                | Self::Funded
                | Self::ProcurementPending
                | Self::Purchased
                | Self::Shipped
                | Self::Delivered
                | Self::Completed
        )
    }

    pub fn accepts_donations(self) -> bool {
        matches!(self, Self::Published | Self::Funding)
    }
}

impl FromStr for CampaignState {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "DRAFT" => Ok(Self::Draft),
            "PUBLISHED" => Ok(Self::Published),
            "FUNDING" => Ok(Self::Funding),
            "FUNDED" => Ok(Self::Funded),
            "PROCUREMENT_PENDING" => Ok(Self::ProcurementPending),
            "PURCHASED" => Ok(Self::Purchased),
            "SHIPPED" => Ok(Self::Shipped),
            "DELIVERED" => Ok(Self::Delivered),
            "COMPLETED" => Ok(Self::Completed),
            "PAUSED" => Ok(Self::Paused),
            "CANCELLED" => Ok(Self::Cancelled),
            "REFUND_REQUIRED" => Ok(Self::RefundRequired),
            "DISPUTED" => Ok(Self::Disputed),
            "ARCHIVED" => Ok(Self::Archived),
            other => Err(DomainError::Validation(format!(
                "Unknown campaign state: {other}"
            ))),
        }
    }
}

/// Evidence provided to authorize sensitive campaign state transitions.
#[derive(Debug, Clone, Default)]
pub struct TransitionContext {
    pub fighter_is_published_and_verified: bool,
    pub verified_raised: Paise,
    pub goal: Paise,
    pub has_approved_purchase_order: bool,
    pub has_shipment_record: bool,
    pub has_delivery_confirmation: bool,
    pub has_reason: bool,
    pub triggered_by_verified_payment: bool,
}

impl CampaignState {
    /// Centralized state transition guard. Rejects invalid or evidence-free jumps.
    pub fn validate_transition(self, target: Self, ctx: &TransitionContext) -> DomainResult<()> {
        if self == target {
            return Err(DomainError::InvalidTransition(format!(
                "Campaign is already in state {}",
                self.as_str()
            )));
        }

        let allowed = match (self, target) {
            (Self::Draft, Self::Published | Self::Archived) => true,
            (Self::Published, Self::Funding | Self::Paused | Self::Cancelled | Self::Archived) => {
                true
            }
            (
                Self::Funding,
                Self::Funded
                | Self::Paused
                | Self::Cancelled
                | Self::RefundRequired
                | Self::Disputed,
            ) => true,
            (
                Self::Paused,
                Self::Published | Self::Funding | Self::Cancelled | Self::RefundRequired,
            ) => true,
            (Self::Funded, Self::ProcurementPending | Self::Disputed | Self::RefundRequired) => {
                true
            }
            (Self::ProcurementPending, Self::Purchased | Self::Disputed | Self::RefundRequired) => {
                true
            }
            (Self::Purchased, Self::Shipped | Self::Disputed | Self::RefundRequired) => true,
            (Self::Shipped, Self::Delivered | Self::Disputed) => true,
            (Self::Delivered, Self::Completed | Self::Disputed) => true,
            (
                Self::Disputed,
                Self::ProcurementPending | Self::RefundRequired | Self::Cancelled | Self::Funding,
            ) => true,
            (Self::RefundRequired, Self::Cancelled | Self::Archived) => true,
            (Self::Cancelled, Self::Archived) => true,
            (Self::Completed, Self::Archived) => true,
            _ => false,
        };

        if !allowed {
            return Err(DomainError::InvalidTransition(format!(
                "Transition {} -> {} is not permitted.",
                self.as_str(),
                target.as_str()
            )));
        }

        match target {
            Self::Published => {
                if !ctx.fighter_is_published_and_verified {
                    return Err(DomainError::InvalidTransition(
                        "Cannot publish campaign until its fighter profile is verified and published.".to_string(),
                    ));
                }
            }
            Self::Funded => {
                if ctx.verified_raised < ctx.goal || !ctx.triggered_by_verified_payment {
                    return Err(DomainError::InvalidTransition(
                        "Cannot mark campaign FUNDED without verified financial records meeting the goal.".to_string(),
                    ));
                }
            }
            Self::Purchased => {
                if !ctx.has_approved_purchase_order {
                    return Err(DomainError::InvalidTransition(
                        "Cannot mark campaign PURCHASED without an approved purchase order."
                            .to_string(),
                    ));
                }
            }
            Self::Shipped => {
                if !ctx.has_shipment_record {
                    return Err(DomainError::InvalidTransition(
                        "Cannot mark campaign SHIPPED without a shipment record.".to_string(),
                    ));
                }
            }
            Self::Delivered => {
                if !ctx.has_delivery_confirmation {
                    return Err(DomainError::InvalidTransition(
                        "Cannot mark campaign DELIVERED without verified delivery confirmation."
                            .to_string(),
                    ));
                }
            }
            Self::Paused | Self::Cancelled | Self::RefundRequired | Self::Disputed => {
                if !ctx.has_reason {
                    return Err(DomainError::InvalidTransition(
                        "A documented reason is required for this transition.".to_string(),
                    ));
                }
            }
            _ => {}
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn forbids_unverified_funded_and_delivered_jumps() {
        let empty = TransitionContext::default();
        assert!(
            CampaignState::Draft
                .validate_transition(CampaignState::Published, &empty)
                .is_err()
        );
        assert!(
            CampaignState::Funding
                .validate_transition(CampaignState::Funded, &empty)
                .is_err()
        );
        assert!(
            CampaignState::Shipped
                .validate_transition(CampaignState::Delivered, &empty)
                .is_err()
        );
        assert!(
            CampaignState::Draft
                .validate_transition(CampaignState::Delivered, &empty)
                .is_err()
        );
    }

    #[test]
    fn allows_valid_lifecycle_with_evidence() {
        let ctx = TransitionContext {
            fighter_is_published_and_verified: true,
            verified_raised: Paise::from_positive(100_000).unwrap(),
            goal: Paise::from_positive(100_000).unwrap(),
            has_approved_purchase_order: true,
            has_shipment_record: true,
            has_delivery_confirmation: true,
            has_reason: true,
            triggered_by_verified_payment: true,
        };
        assert!(
            CampaignState::Draft
                .validate_transition(CampaignState::Published, &ctx)
                .is_ok()
        );
        assert!(
            CampaignState::Published
                .validate_transition(CampaignState::Funding, &ctx)
                .is_ok()
        );
        assert!(
            CampaignState::Funding
                .validate_transition(CampaignState::Funded, &ctx)
                .is_ok()
        );
        assert!(
            CampaignState::Funded
                .validate_transition(CampaignState::ProcurementPending, &ctx)
                .is_ok()
        );
        assert!(
            CampaignState::ProcurementPending
                .validate_transition(CampaignState::Purchased, &ctx)
                .is_ok()
        );
        assert!(
            CampaignState::Purchased
                .validate_transition(CampaignState::Shipped, &ctx)
                .is_ok()
        );
        assert!(
            CampaignState::Shipped
                .validate_transition(CampaignState::Delivered, &ctx)
                .is_ok()
        );
        assert!(
            CampaignState::Delivered
                .validate_transition(CampaignState::Completed, &ctx)
                .is_ok()
        );
    }
}
