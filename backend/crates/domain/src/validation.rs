use crate::error::{DomainError, DomainResult};

pub const ALLOWED_BOXING_CATEGORIES: &[&str] = &[
    "Youth",
    "Junior",
    "Elite",
    "Women",
    "Para-Boxing",
    "Amateur",
];

pub const ALLOWED_AD_PLACEMENT_KEYS: &[&str] =
    &["directory_sidebar", "story_footer", "public_content_footer"];

pub const ALLOWED_AD_PAGES: &[&str] = &[
    "/fighters",
    "/stories",
    "/how-it-works",
    "/about",
    "/privacy-policy",
];

pub const PROHIBITED_AD_PREFIXES: &[&str] = &[
    "/donate",
    "/checkout",
    "/payment",
    "/login",
    "/signup",
    "/register",
    "/reset-password",
    "/donor",
    "/track",
    "/admin",
    "/documents",
    "/transparency",
];

pub fn normalize_and_validate_email(raw: &str) -> DomainResult<String> {
    let trimmed = raw.trim().to_ascii_lowercase();
    if trimmed.len() < 5 || trimmed.len() > 254 {
        return Err(DomainError::Validation(
            "Invalid email address length.".to_string(),
        ));
    }
    if trimmed.contains(['\r', '\n', ' ', '\t', ',', ';']) {
        return Err(DomainError::Validation(
            "Invalid characters in email address.".to_string(),
        ));
    }
    let Some((local, domain)) = trimmed.split_once('@') else {
        return Err(DomainError::Validation(
            "Email address must contain '@'.".to_string(),
        ));
    };
    if local.is_empty()
        || local.len() > 64
        || domain.len() < 3
        || !domain.contains('.')
        || domain.contains('@')
    {
        return Err(DomainError::Validation(
            "Invalid email address format.".to_string(),
        ));
    }
    if domain.starts_with('.') || domain.ends_with('.') || domain.contains("..") {
        return Err(DomainError::Validation("Invalid email domain.".to_string()));
    }
    Ok(trimmed)
}

pub fn validate_password(password: &str) -> DomainResult<()> {
    let len = password.chars().count();
    if len < 12 {
        return Err(DomainError::Validation(
            "Password must be at least 12 characters long.".to_string(),
        ));
    }
    if len > 128 {
        return Err(DomainError::Validation(
            "Password must not exceed 128 characters.".to_string(),
        ));
    }
    let lower = password.to_ascii_lowercase();
    const WEAK: &[&str] = &[
        "password1234",
        "123456789012",
        "qwertyuiop12",
        "admin1234567",
        "fightfor1234",
        "changeme1234",
    ];
    if WEAK.iter().any(|w| lower == *w) {
        return Err(DomainError::Validation(
            "Password is too common; choose a stronger passphrase.".to_string(),
        ));
    }
    Ok(())
}

pub fn validate_slug(slug: &str) -> DomainResult<()> {
    if slug.is_empty() || slug.len() > 120 {
        return Err(DomainError::Validation(
            "Slug length must be 1..=120 characters.".to_string(),
        ));
    }
    let valid_chars = slug
        .bytes()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if !valid_chars || slug.starts_with('-') || slug.ends_with('-') || slug.contains("--") {
        return Err(DomainError::Validation(
            "Slug must contain lowercase letters, digits, and single hyphens.".to_string(),
        ));
    }
    Ok(())
}

pub fn validate_boxing_category(category: &str) -> DomainResult<()> {
    if ALLOWED_BOXING_CATEGORIES.contains(&category) {
        Ok(())
    } else {
        Err(DomainError::Validation(
            "Unsupported boxing category.".to_string(),
        ))
    }
}

pub fn validate_pagination(page: Option<i64>, per_page: Option<i64>) -> (i64, i64, i64) {
    let p = page.unwrap_or(1).clamp(1, 10_000);
    let pp = per_page.unwrap_or(12).clamp(1, 50);
    let offset = (p - 1).saturating_mul(pp);
    (p, pp, offset)
}

pub fn validate_search_query(q: Option<&str>) -> Option<String> {
    let raw = q?.trim();
    if raw.is_empty() {
        return None;
    }
    let cleaned: String = raw
        .chars()
        .take(80)
        .filter(|c| c.is_alphanumeric() || *c == ' ' || *c == '-')
        .collect();
    let final_q = cleaned.trim().to_string();
    if final_q.is_empty() {
        None
    } else {
        Some(final_q)
    }
}

pub fn validate_ad_publisher_id(id: &str) -> DomainResult<()> {
    // Google AdSense publisher ID format: ca-pub-################ (16 digits)
    let ok =
        id.starts_with("ca-pub-") && id.len() == 23 && id[7..].bytes().all(|b| b.is_ascii_digit());
    if ok {
        Ok(())
    } else {
        Err(DomainError::Validation(
            "Invalid AdSense publisher ID format (expected ca-pub-XXXXXXXXXXXXXXXX).".to_string(),
        ))
    }
}

pub fn validate_ad_slot_id(slot: &str) -> DomainResult<()> {
    let ok = (6..=20).contains(&slot.len()) && slot.bytes().all(|b| b.is_ascii_digit());
    if ok {
        Ok(())
    } else {
        Err(DomainError::Validation(
            "Ad slot identifier must be 6 to 20 digits only.".to_string(),
        ))
    }
}

pub fn is_ad_allowed_on_path(path: &str) -> bool {
    let normalized = path.split(['?', '#']).next().unwrap_or("");
    if PROHIBITED_AD_PREFIXES
        .iter()
        .any(|prefix| normalized == *prefix || normalized.starts_with(&format!("{prefix}/")))
    {
        return false;
    }
    ALLOWED_AD_PAGES.iter().any(|allowed| {
        normalized == *allowed || (allowed == &"/stories" && normalized.starts_with("/stories/"))
    })
}

/// Prevents CSV formula injection (=, +, -, @, tab, CR) when exporting financial reports.
pub fn csv_safe_cell(raw: &str) -> String {
    let sanitized = raw.replace(['\r', '\n'], " ");
    let needs_prefix = sanitized
        .chars()
        .next()
        .is_some_and(|c| matches!(c, '=' | '+' | '-' | '@' | '\t'));
    let prefixed = if needs_prefix {
        format!("'{sanitized}")
    } else {
        sanitized
    };
    let escaped = prefixed.replace('"', "\"\"");
    format!("\"{escaped}\"")
}

/// Prevents open redirects: allows only relative single-slash internal paths.
pub fn validate_safe_redirect(target: &str) -> bool {
    target.starts_with('/') && !target.starts_with("//") && !target.contains(['\\', '\r', '\n'])
}

/// Rejects path traversal attempts in logical storage keys.
pub fn validate_storage_key(key: &str) -> DomainResult<()> {
    if key.is_empty()
        || key.len() > 240
        || key.starts_with('/')
        || key.contains("..")
        || key.contains('\\')
        || key.contains('\0')
        || !key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'/' | b'-' | b'_' | b'.'))
    {
        return Err(DomainError::Validation(
            "Unsafe storage key rejected.".to_string(),
        ));
    }
    Ok(())
}

/// Strip ASCII control characters to prevent log injection.
pub fn sanitize_for_log(raw: &str) -> String {
    raw.chars().take(200).filter(|c| !c.is_control()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn email_and_header_injection() {
        assert_eq!(
            normalize_and_validate_email(" Donor@Example.ORG ").unwrap(),
            "donor@example.org"
        );
        assert!(normalize_and_validate_email("a@b.com\r\nBcc:evil@x.com").is_err());
    }

    #[test]
    fn csv_injection_and_path_traversal() {
        assert_eq!(
            csv_safe_cell("=CMD|' /C calc'!A0"),
            "\"'=CMD|' /C calc'!A0\""
        );
        assert!(validate_storage_key("../../etc/passwd").is_err());
        assert!(validate_storage_key("fighters/uuid/portrait.jpg").is_ok());
    }

    #[test]
    fn ad_path_restrictions() {
        assert!(is_ad_allowed_on_path("/fighters"));
        assert!(is_ad_allowed_on_path("/stories/first-ring"));
        assert!(!is_ad_allowed_on_path("/donate"));
        assert!(!is_ad_allowed_on_path("/admin/ledger"));
        assert!(!is_ad_allowed_on_path("/donor"));
        assert!(!is_ad_allowed_on_path("/track/abc"));
        assert!(!is_ad_allowed_on_path("/login"));
    }

    #[test]
    fn safe_redirects() {
        assert!(validate_safe_redirect("/donor"));
        assert!(!validate_safe_redirect("//evil.com"));
        assert!(!validate_safe_redirect("https://evil.com"));
    }
}
