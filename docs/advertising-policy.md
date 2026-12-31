# Advertising Policy & Security

- **Default State:** Disabled (`global_enabled = false`, `global_kill_switch = true`, `approval_status = 'not_approved'`).
- **Primary Provider:** Configurable Google AdSense (`ca-pub-XXXXXXXXXXXXXXXX` and 6–20 digit slot IDs validated strictly; no arbitrary HTML/JS injection).
- **Meta Interface:** `meta_future` is registered as `is_supported = false` and blocked from activation; Meta Audience Network is not assumed to support ordinary web display ads.
- **Allowed Placements:** `/fighters` desktop sidebar (`directory_sidebar`), `/stories` & `/stories/*` footer (`story_footer`), `/how-it-works` and `/about` footers (`public_content_footer`).
- **Prohibited Surfaces:** `/donate`, `/checkout`, `/payment`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/donor`, `/track`, `/admin`, `/transparency`, and homepage hero/checkout paths.
- **CSP Isolation:** Global baseline `Content-Security-Policy` in `next.config.ts` does NOT allow third-party ad network scripts. Before enabling approved AdSense in production, add a route-scoped CSP strictly limited to the allowed editorial paths only.
- **Privacy:** Donor identity, donation references, financial stats, and session cookies are never exposed to advertising providers.
- **Accounting:** Ad revenue posts strictly to `4200-AD_REVENUE` and `1100-AD_RECEIVABLES`.
