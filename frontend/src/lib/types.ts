export interface PublicConfig {
  brand_name: string;
  brand_tagline: string;
  support_email: string;
  domestic_only: boolean;
  enabled_currencies: string[];
  international_donations_enabled: boolean;
  live_payments_enabled: boolean;
  payments_mode: string;
  min_donation_paise: number;
  max_donation_paise: number;
  legal_entity_name: string;
  legal_registration_number: string;
  tax_exemption_claim_enabled: boolean;
  tax_exemption_label: string;
  fcra_authorized: boolean;
  platform_commission_percent: number;
  ads_global_enabled: boolean;
  ads_global_kill_switch: boolean;
}

export interface ImpactStats {
  fighters_supported: number;
  equipment_delivered: number;
  verified_donations_count: number;
  verified_donations_paise: number;
  active_campaigns: number;
  published_fighters: number;
  currency: string;
}

export interface TransparencyReport {
  currency: string;
  donations_received_paise: number;
  equipment_expenditure_paise: number;
  delivery_expenditure_paise: number;
  payment_processing_charges_paise: number;
  advertising_income_received_paise: number;
  advertising_income_accrued_paise: number;
  operating_expenses_paise: number;
  refunds_paise: number;
  remaining_restricted_funds_paise: number;
  ledger_balanced: boolean;
  total_debits_paise: number;
  total_credits_paise: number;
}

export interface FighterCardItem {
  id: string;
  slug: string;
  display_name: string;
  public_state: string;
  public_city: string;
  boxing_category: string;
  weight_class: string | null;
  short_story: string;
  verification_badge: boolean;
  is_featured: boolean;
  portrait_path: string | null;
  primary_campaign_id: string | null;
  primary_equipment: string | null;
  goal_paise: number;
  verified_raised_paise: number;
  remaining_paise: number;
  progress_percent: number;
}

export interface PaginatedFighters {
  items: FighterCardItem[];
  total: number;
  page: number;
  per_page: number;
}

export interface EquipmentCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  image_path: string | null;
  active_campaign_count: number;
}

export interface PublicStory {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  cover_image_path: string | null;
  ads_eligible: boolean;
  published_at: string | null;
}

export interface PublicProof {
  id: string;
  campaign_title: string;
  fighter_slug: string;
  fighter_name: string;
  public_summary: string;
  condition_notes: string;
  redacted_invoice_path: string | null;
  confirmed_at: string;
}

export interface FighterProfile {
  id: string;
  slug: string;
  display_name: string;
  public_state: string;
  public_city: string;
  boxing_category: string;
  weight_class: string | null;
  stance: string | null;
  short_story: string;
  full_story: string;
  verification_badge: boolean;
  portrait_path: string | null;
  cover_path: string | null;
  published_at: string | null;
  achievements: Array<{
    id: string;
    title: string;
    competition: string;
    year: number;
    result: string;
    verified: boolean;
  }>;
  campaigns: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    equipment_category: string;
    equipment_category_slug: string;
    required_quantity: number;
    goal_paise: number;
    estimated_procurement_paise: number;
    verified_raised_paise: number;
    active_reserved_paise: number;
    remaining_paise: number;
    progress_percent: number;
    state: string;
    image_path: string | null;
    accepts_donations: boolean;
  }>;
  updates: Array<{
    id: string;
    title: string;
    body: string;
    published_at: string | null;
  }>;
  deliveries: Array<{
    id: string;
    campaign_id: string;
    public_summary: string;
    condition_notes: string;
    redacted_invoice_path: string | null;
    confirmed_at: string;
  }>;
}

export interface ContentPage {
  slug: string;
  title: string;
  body: string;
  version: string;
  ads_eligible: boolean;
  updated_at: string;
}

export type AnnouncementCategory =
  | "Announcement"
  | "Equipment Drive"
  | "Delivery Update"
  | "Safety Notice"
  | "Platform";

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  is_pinned: boolean;
  published_at: string;
}
