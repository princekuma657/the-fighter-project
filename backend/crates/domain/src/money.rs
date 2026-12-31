use serde::{Deserialize, Serialize};
use std::fmt;

use crate::error::{DomainError, DomainResult};

/// Supported currencies. Launch configuration enables INR only.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Currency {
    #[serde(rename = "INR")]
    Inr,
}

impl Currency {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Inr => "INR",
        }
    }

    pub fn parse_launch_currency(input: &str) -> DomainResult<Self> {
        if input.eq_ignore_ascii_case("INR") {
            Ok(Self::Inr)
        } else {
            Err(DomainError::ComplianceBlocked(
                "Only INR donations are enabled at launch.".to_string(),
            ))
        }
    }
}

impl fmt::Display for Currency {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Strictly integer minor units (INR paise). Floating-point math is forbidden.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, Default,
)]
#[serde(transparent)]
pub struct Paise(i64);

impl Paise {
    pub const ZERO: Self = Self(0);

    pub fn from_non_negative(value: i64) -> DomainResult<Self> {
        if value < 0 {
            return Err(DomainError::Validation(
                "Monetary amount cannot be negative.".to_string(),
            ));
        }
        Ok(Self(value))
    }

    pub fn from_positive(value: i64) -> DomainResult<Self> {
        if value <= 0 {
            return Err(DomainError::Validation(
                "Monetary amount must be strictly positive.".to_string(),
            ));
        }
        Ok(Self(value))
    }

    pub const fn as_i64(self) -> i64 {
        self.0
    }

    pub fn checked_add(self, rhs: Self) -> DomainResult<Self> {
        self.0
            .checked_add(rhs.0)
            .map(Self)
            .ok_or(DomainError::MonetaryOverflow)
    }

    pub fn checked_sub(self, rhs: Self) -> DomainResult<Self> {
        let out = self
            .0
            .checked_sub(rhs.0)
            .ok_or(DomainError::MonetaryOverflow)?;
        if out < 0 {
            return Err(DomainError::Validation(
                "Resulting monetary balance cannot be negative.".to_string(),
            ));
        }
        Ok(Self(out))
    }

    pub fn checked_mul_qty(self, quantity: i64) -> DomainResult<Self> {
        if quantity < 0 {
            return Err(DomainError::Validation(
                "Quantity cannot be negative.".to_string(),
            ));
        }
        self.0
            .checked_mul(quantity)
            .map(Self)
            .ok_or(DomainError::MonetaryOverflow)
    }

    /// Computes remaining campaign funding safely without underflow.
    pub fn remaining_toward(goal: Self, raised: Self, reserved: Self) -> DomainResult<Self> {
        let committed = raised.checked_add(reserved)?;
        if committed.0 >= goal.0 {
            Ok(Self::ZERO)
        } else {
            Ok(Self(goal.0 - committed.0))
        }
    }

    /// Computes integer percentage (0..=100) without floating-point arithmetic.
    pub fn progress_percent_floor(raised: Self, goal: Self) -> u8 {
        if goal.0 <= 0 || raised.0 <= 0 {
            return 0;
        }
        let numerator = (raised.0 as i128).saturating_mul(100);
        let pct = numerator / (goal.0 as i128);
        pct.clamp(0, 100) as u8
    }

    /// Formats INR paise cleanly using Indian digit grouping (e.g., ₹1,25,000 or ₹1,250.50).
    pub fn format_inr(self) -> String {
        let abs = (self.0 as i128).unsigned_abs();
        let rupees = abs / 100;
        let rem = abs % 100;
        let r_str = format_indian_integer(rupees);
        let sign = if self.0 < 0 { "-" } else { "" };
        if rem == 0 {
            format!("{sign}₹{r_str}")
        } else {
            format!("{sign}₹{r_str}.{rem:02}")
        }
    }
}

fn format_indian_integer(n: u128) -> String {
    let s = n.to_string();
    if s.len() <= 3 {
        return s;
    }
    let (prefix, last3) = s.split_at(s.len() - 3);
    let mut parts: Vec<&str> = Vec::new();
    let mut end = prefix.len();
    while end > 2 {
        let start = end - 2;
        parts.push(&prefix[start..end]);
        end = start;
    }
    if end > 0 {
        parts.push(&prefix[0..end]);
    }
    parts.reverse();
    format!("{},{}", parts.join(","), last3)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checked_arithmetic_and_overflow() {
        let a = Paise::from_positive(10_000).unwrap();
        let b = Paise::from_positive(5_050).unwrap();
        assert_eq!(a.checked_add(b).unwrap().as_i64(), 15_050);
        assert_eq!(a.checked_sub(b).unwrap().as_i64(), 4_950);
        assert!(b.checked_sub(a).is_err());
        assert_eq!(
            Paise::from_positive(i64::MAX)
                .unwrap()
                .checked_add(Paise::from_positive(1).unwrap()),
            Err(DomainError::MonetaryOverflow)
        );
    }

    #[test]
    fn remaining_and_progress_math() {
        let goal = Paise::from_positive(500_000).unwrap();
        let raised = Paise::from_non_negative(250_000).unwrap();
        let reserved = Paise::from_non_negative(100_000).unwrap();
        assert_eq!(
            Paise::remaining_toward(goal, raised, reserved)
                .unwrap()
                .as_i64(),
            150_000
        );
        assert_eq!(Paise::progress_percent_floor(raised, goal), 50);
        assert_eq!(Paise::progress_percent_floor(goal, goal), 100);
    }

    #[test]
    fn indian_formatting() {
        assert_eq!(Paise::from_non_negative(0).unwrap().format_inr(), "₹0");
        assert_eq!(
            Paise::from_non_negative(125_000).unwrap().format_inr(),
            "₹1,250"
        );
        assert_eq!(
            Paise::from_non_negative(12_500_050).unwrap().format_inr(),
            "₹1,25,000.50"
        );
    }

    #[test]
    fn launch_currency_enforces_inr() {
        assert_eq!(
            Currency::parse_launch_currency("INR").unwrap(),
            Currency::Inr
        );
        assert!(Currency::parse_launch_currency("USD").is_err());
        assert!(Currency::parse_launch_currency("EUR").is_err());
    }
}
