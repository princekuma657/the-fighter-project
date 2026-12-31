#![forbid(unsafe_code)]

pub mod campaign;
pub mod error;
pub mod ledger;
pub mod media;
pub mod money;
pub mod rbac;
pub mod validation;

pub use campaign::{CampaignState, TransitionContext};
pub use error::{DomainError, DomainResult};
pub use ledger::{BalancedTransaction, LedgerAccountCode, LedgerLine};
pub use media::{AllowedFileKind, FileValidationError, sniff_file_type};
pub use money::{Currency, Paise};
pub use rbac::{Permission, Role, can_approve_dual_control};
