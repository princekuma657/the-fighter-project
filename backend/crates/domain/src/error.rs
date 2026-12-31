use thiserror::Error;

pub type DomainResult<T> = Result<T, DomainError>;

#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum DomainError {
    #[error("validation error: {0}")]
    Validation(String),

    #[error("authentication required")]
    Unauthorized,

    #[error("access denied")]
    Forbidden,

    #[error("resource not found")]
    NotFound,

    #[error("conflict: {0}")]
    Conflict(String),

    #[error("invalid state transition: {0}")]
    InvalidTransition(String),

    #[error("arithmetic overflow in monetary calculation")]
    MonetaryOverflow,

    #[error("donation would exceed remaining campaign funding requirement")]
    OverfundingPrevented,

    #[error("compliance gate blocked: {0}")]
    ComplianceBlocked(String),

    #[error("dual control required: {0}")]
    DualControlRequired(String),

    #[error("rate limit exceeded")]
    RateLimited,

    #[error("reauthentication required")]
    ReauthRequired,

    #[error("internal error")]
    Internal(String),
}
