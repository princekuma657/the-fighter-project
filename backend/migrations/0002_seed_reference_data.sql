-- FIGHTFOR reference seed data ONLY.
-- IMPORTANT: Zero fabricated fighter profiles, donations, or financial figures are seeded.

-- Roles
INSERT INTO roles (code, name, description, is_staff) VALUES
    ('DONOR', 'Donor', 'Optional registered donor account with access only to personal records.', FALSE),
    ('CONTENT_OPERATOR', 'Content Operator', 'Manages draft fighter profiles, stories, and editorial pages.', TRUE),
    ('FIGHTER_VERIFIER', 'Fighter Verifier', 'Verifies fighter eligibility, consent records, and documents.', TRUE),
    ('PROCUREMENT_OPERATOR', 'Procurement Operator', 'Manages vendors, purchase orders, shipments, and delivery proofs.', TRUE),
    ('FINANCE_ADMIN', 'Finance Administrator', 'Reviews donations, ledger, settlements, refunds, and financial approvals.', TRUE),
    ('AUDITOR', 'Auditor', 'Read-only access to financial ledger, reconciliation, and audit logs.', TRUE),
    ('SUPER_ADMIN', 'Super Administrator', 'Manages staff roles, platform settings, and security controls without bypassing ledger rules.', TRUE)
ON CONFLICT (code) DO NOTHING;

-- Granular permissions
INSERT INTO permissions (code, description) VALUES
    ('fighters.read_admin', 'View draft and private fighter records'),
    ('fighters.write', 'Create and edit draft fighter profiles and media'),
    ('fighters.verify', 'Record fighter verification decisions and consent checks'),
    ('fighters.publish', 'Publish, unpublish, and archive verified fighter profiles'),
    ('fighters.documents.read', 'Access private fighter verification documents via short-lived download'),
    ('campaigns.read_admin', 'View all campaigns including drafts'),
    ('campaigns.write', 'Create and edit draft equipment campaigns'),
    ('campaigns.transition', 'Transition campaign states within allowed rules'),
    ('donations.read_admin', 'View donor donation records in admin console'),
    ('payments.read_admin', 'View payment orders, transactions, webhooks, and settlements'),
    ('ledger.read', 'Read double-entry financial ledger accounts and entries'),
    ('ledger.adjust', 'Create adjustment or reversal ledger transactions'),
    ('refunds.request', 'Initiate refund requests'),
    ('refunds.approve', 'Approve or reject refund requests (dual control)'),
    ('reconciliation.manage', 'Resolve payment and balance reconciliation issues'),
    ('vendors.manage', 'Create and verify equipment vendors'),
    ('procurement.write', 'Create purchase orders and shipment updates'),
    ('procurement.approve', 'Approve purchase orders (dual control)'),
    ('delivery.confirm', 'Confirm equipment deliveries and publish proof of impact'),
    ('content.manage', 'Manage editorial stories and public policy pages'),
    ('ads.manage', 'Configure approved advertisement providers and placements'),
    ('ads.revenue.write', 'Record advertising revenue entries separately from donations'),
    ('audit.read', 'View audit logs and security events'),
    ('reports.export', 'Export redacted financial reports'),
    ('donors.read_admin', 'View donor account summaries'),
    ('staff.manage', 'Manage staff accounts and role assignments'),
    ('settings.manage', 'Manage platform, brand, compliance, and security settings')
ON CONFLICT (code) DO NOTHING;

-- Assign permissions to roles (separation of duties enforced)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.code = 'CONTENT_OPERATOR' AND p.code IN (
    'fighters.read_admin', 'fighters.write', 'campaigns.read_admin', 'campaigns.write', 'content.manage'
)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.code = 'FIGHTER_VERIFIER' AND p.code IN (
    'fighters.read_admin', 'fighters.verify', 'fighters.publish', 'fighters.documents.read',
    'campaigns.read_admin', 'campaigns.transition', 'audit.read'
)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.code = 'PROCUREMENT_OPERATOR' AND p.code IN (
    'fighters.read_admin', 'campaigns.read_admin', 'campaigns.transition',
    'vendors.manage', 'procurement.write', 'delivery.confirm'
)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.code = 'FINANCE_ADMIN' AND p.code IN (
    'fighters.read_admin', 'campaigns.read_admin', 'donations.read_admin', 'payments.read_admin',
    'ledger.read', 'ledger.adjust', 'refunds.request', 'refunds.approve',
    'reconciliation.manage', 'procurement.approve', 'ads.revenue.write',
    'reports.export', 'donors.read_admin', 'audit.read'
)
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.code = 'AUDITOR' AND p.code IN (
    'fighters.read_admin', 'campaigns.read_admin', 'donations.read_admin', 'payments.read_admin',
    'ledger.read', 'reports.export', 'audit.read'
)
ON CONFLICT DO NOTHING;

-- SUPER_ADMIN receives governance, security, publishing, and read visibility;
-- NOTE: Cannot bypass dual-control ledger rules or approve their own requested financial actions.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.code = 'SUPER_ADMIN'
ON CONFLICT DO NOTHING;

-- Equipment categories (real catalog taxonomy, zero fake fighter campaigns)
INSERT INTO equipment_categories (slug, name, description, image_path, sort_order) VALUES
    ('gloves', 'Boxing Gloves', 'Training, bag, and competition-grade leather boxing gloves.', '/images/equip-gloves.jpg', 1),
    ('shoes', 'Boxing Shoes', 'Lightweight ankle-support boxing boots built for ring grip.', '/images/equip-shoes.jpg', 2),
    ('headguards', 'Headguards', 'Competition and sparring protective headgear for athlete safety.', '/images/equip-headguard.jpg', 3),
    ('protective-equipment', 'Protective Equipment', 'Hand wraps, mouthguards, groin guards, and chest protection.', '/images/equip-headguard.jpg', 4),
    ('training-equipment', 'Training Equipment', 'Skipping ropes, focus mitts, heavy bag gear, and conditioning kits.', '/images/story-training.jpg', 5)
ON CONFLICT (slug) DO NOTHING;

-- Chart of accounts for strict double-entry nonprofit accounting (INR paise)
INSERT INTO ledger_accounts (code, name, account_type, normal_balance, is_restricted) VALUES
    ('1000-CASH_BANK', 'Operating Bank Account (INR)', 'asset', 'debit', FALSE),
    ('1010-RESTRICTED_BANK', 'Restricted Donation Bank Account (INR)', 'asset', 'debit', TRUE),
    ('1020-GATEWAY_CLEARING', 'Payment Gateway Settlement Clearing', 'asset', 'debit', TRUE),
    ('1100-AD_RECEIVABLES', 'Advertising Receivables', 'asset', 'debit', FALSE),
    ('2000-RESTRICTED_LIABILITY', 'Restricted Equipment Campaign Funds', 'liability', 'credit', TRUE),
    ('2100-REFUNDS_PAYABLE', 'Pending Donor Refunds Payable', 'liability', 'credit', TRUE),
    ('3000-UNRESTRICTED_NET', 'Unrestricted Operating Net Assets', 'equity', 'credit', FALSE),
    ('4000-DONATIONS_RESTRICTED', 'Restricted Charitable Donations', 'income', 'credit', TRUE),
    ('4100-OPERATING_INCOME', 'Unrestricted Operating Income', 'income', 'credit', FALSE),
    ('4200-AD_REVENUE', 'Advertising Revenue (Non-Donation)', 'income', 'credit', FALSE),
    ('5000-EQUIPMENT_PROCUREMENT', 'Equipment Procurement Expenditure', 'expense', 'debit', TRUE),
    ('5100-DELIVERY_EXPENSE', 'Equipment Delivery & Logistics Expenditure', 'expense', 'debit', TRUE),
    ('5200-PAYMENT_FEES', 'Payment Processing Charges', 'expense', 'debit', FALSE),
    ('5300-HOSTING_EXPENSE', 'Hosting & Infrastructure Expenditure', 'expense', 'debit', FALSE),
    ('5400-ADMIN_EXPENSE', 'Administrative & Compliance Expenditure', 'expense', 'debit', FALSE),
    ('5500-REFUND_CONTRA', 'Donation Refunds & Chargebacks', 'expense', 'debit', TRUE)
ON CONFLICT (code) DO NOTHING;

-- Advertisement providers (disabled and unapproved by default)
INSERT INTO ad_providers (code, display_name, is_supported, is_enabled, publisher_id, require_consent, approval_status) VALUES
    ('google_adsense', 'Google AdSense', TRUE, FALSE, NULL, TRUE, 'not_approved'),
    ('meta_future', 'Meta Future Monetization Interface', FALSE, FALSE, NULL, TRUE, 'not_approved')
ON CONFLICT (code) DO NOTHING;

INSERT INTO ad_placements (provider_id, placement_key, page_allowlist, ad_slot_id, show_desktop, show_mobile, is_enabled, reserved_height_px)
SELECT id, 'directory_sidebar', ARRAY['/fighters'], NULL, TRUE, FALSE, FALSE, 250 FROM ad_providers WHERE code = 'google_adsense'
ON CONFLICT (placement_key) DO NOTHING;

INSERT INTO ad_placements (provider_id, placement_key, page_allowlist, ad_slot_id, show_desktop, show_mobile, is_enabled, reserved_height_px)
SELECT id, 'story_footer', ARRAY['/stories'], NULL, TRUE, FALSE, FALSE, 120 FROM ad_providers WHERE code = 'google_adsense'
ON CONFLICT (placement_key) DO NOTHING;

INSERT INTO ad_placements (provider_id, placement_key, page_allowlist, ad_slot_id, show_desktop, show_mobile, is_enabled, reserved_height_px)
SELECT id, 'public_content_footer', ARRAY['/how-it-works', '/about'], NULL, TRUE, FALSE, FALSE, 120 FROM ad_providers WHERE code = 'google_adsense'
ON CONFLICT (placement_key) DO NOTHING;

-- Default platform settings (configurable centrally, zero fake certifications)
INSERT INTO platform_settings (key, value, description) VALUES
    ('brand', '{"name":"The Fighter Project","tagline":"Built for fighters. Powered by people.","supportEmail":""}'::jsonb, 'Centrally configurable brand identity.'),
    ('compliance', '{"domesticOnly":true,"enabledCurrencies":["INR"],"internationalDonationsEnabled":false,"livePaymentsEnabled":false,"legalEntityName":"","legalRegistrationNumber":"","taxExemptionClaimEnabled":false,"taxExemptionLabel":"","fcraAuthorized":false}'::jsonb, 'Legal and nonprofit launch gates.'),
    ('advertising', '{"globalEnabled":false,"globalKillSwitch":true,"requireConsent":true}'::jsonb, 'Global advertisement kill switch and consent gate.'),
    ('donation_policy', '{"platformCommissionPercent":0,"directCashTransfersToFighters":false,"excessFundsPolicy":"refund_or_donor_consented_reallocation"}'::jsonb, 'Core nonprofit donation policy settings.')
ON CONFLICT (key) DO NOTHING;

-- Policy and informational pages (truthful placeholders without fake legal registrations)
INSERT INTO content_pages (slug, title, body, version, is_published, ads_eligible) VALUES
    ('donation-policy', 'Donation Policy', 'Every contribution is allocated strictly to a specific verified fighter equipment campaign. Platform commission is zero. Funds are never transferred directly to athletes; the organization purchases equipment from vetted vendors and delivers it directly. Real donations remain disabled until legal onboarding and payment-provider verification are completed.', '1.0', TRUE, FALSE),
    ('refund-policy', 'Refund Policy', 'Refunds may be requested for cancelled campaigns, duplicate charges, or overfunded reservations that cannot be fulfilled. Excess contributions are never silently redirected to another fighter. Refund requests require authorized finance review and independent dual approval before processing.', '1.0', TRUE, FALSE),
    ('privacy-policy', 'Privacy Policy', 'We practice strict data minimization. Public fighter profiles never disclose private home addresses, personal phone numbers, government identification documents, bank details, or private coach contacts. Donor identity and financial data are never shared with advertising providers.', '1.0', TRUE, TRUE),
    ('terms-of-use', 'Terms of Use', 'Use of this platform is subject to applicable laws of India. At launch, donations are domestic-only in INR once live payment onboarding is complete. No gambling, betting, cryptocurrency, wallets, or peer-to-peer transfers are offered.', '1.0', TRUE, FALSE),
    ('safeguarding-policy', 'Safeguarding Policy', 'Athletes do not register publicly or manage accounts. Only authorized verifiers approve profiles following documented consent checks. Profiles involving minors require explicit documented guardian consent and additional privacy controls.', '1.0', TRUE, FALSE),
    ('advertisement-disclosure', 'Advertisement Disclosure', 'When approved and enabled, clearly labeled advertisements may appear only on non-financial public content pages (fighter directory sidebar, editorial stories, and selected informational footers) to help fund legitimate operating expenses. Advertisements never appear on checkout, confirmation, authentication, donor, guest-tracking, or administrative pages. Advertising revenue is accounted for separately from charitable donations.', '1.0', TRUE, FALSE)
ON CONFLICT (slug) DO NOTHING;
