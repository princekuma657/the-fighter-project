use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use fightfor_domain::DomainError;
use serde::Serialize;

#[derive(Debug, Serialize)]
struct ErrorBody {
    error: &'static str,
    message: String,
}

#[derive(Debug)]
pub struct ApiError(pub DomainError);

impl From<DomainError> for ApiError {
    fn from(err: DomainError) -> Self {
        Self(err)
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(err: sqlx::Error) -> Self {
        // Never leak database details, SQL statements, or internal errors to clients.
        tracing::error!(db_error = %err, "Database operation failed");
        Self(DomainError::Internal(
            "Database request failed.".to_string(),
        ))
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, code, message) = match self.0 {
            DomainError::Validation(msg) => (StatusCode::BAD_REQUEST, "validation_error", msg),
            DomainError::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "unauthorized",
                "Authentication is required.".to_string(),
            ),
            DomainError::Forbidden => (
                StatusCode::FORBIDDEN,
                "forbidden",
                "You do not have permission to perform this action.".to_string(),
            ),
            DomainError::NotFound => (
                StatusCode::NOT_FOUND,
                "not_found",
                "The requested resource was not found.".to_string(),
            ),
            DomainError::Conflict(msg) => (StatusCode::CONFLICT, "conflict", msg),
            DomainError::InvalidTransition(msg) => {
                (StatusCode::CONFLICT, "invalid_transition", msg)
            }
            DomainError::MonetaryOverflow => (
                StatusCode::BAD_REQUEST,
                "monetary_overflow",
                "Invalid monetary value.".to_string(),
            ),
            DomainError::OverfundingPrevented => (
                StatusCode::CONFLICT,
                "overfunding_prevented",
                "This amount exceeds the campaign's remaining funding goal.".to_string(),
            ),
            DomainError::ComplianceBlocked(msg) => {
                (StatusCode::UNPROCESSABLE_ENTITY, "compliance_blocked", msg)
            }
            DomainError::DualControlRequired(msg) => {
                (StatusCode::CONFLICT, "dual_control_required", msg)
            }
            DomainError::RateLimited => (
                StatusCode::TOO_MANY_REQUESTS,
                "rate_limited",
                "Too many requests. Please try again later.".to_string(),
            ),
            DomainError::ReauthRequired => (
                StatusCode::FORBIDDEN,
                "reauth_required",
                "Please re-enter your password to perform this sensitive operation.".to_string(),
            ),
            DomainError::Internal(msg) => {
                tracing::error!(internal_error = %msg, "Unhandled internal error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal_error",
                    "An unexpected error occurred.".to_string(),
                )
            }
        };

        (
            status,
            Json(ErrorBody {
                error: code,
                message,
            }),
        )
            .into_response()
    }
}

pub type ApiResult<T> = Result<T, ApiError>;
