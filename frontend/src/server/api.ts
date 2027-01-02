import "server-only";

import type {
  AnnouncementItem,
  ContentPage,
  EquipmentCategory,
  FighterProfile,
  ImpactStats,
  PaginatedFighters,
  PublicConfig,
  PublicProof,
  PublicStory,
  TransparencyReport,
} from "@/lib/types";

export function getBackendBaseUrl(): string {
  return (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
}

export function getFallbackPublicConfig(): PublicConfig {
  return {
    brand_name: process.env.BRAND_NAME || "The Fighter Project",
    brand_tagline: "Built for fighters. Powered by people.",
    support_email: process.env.SUPPORT_EMAIL || "",
    domestic_only: true,
    enabled_currencies: ["INR"],
    international_donations_enabled: false,
    live_payments_enabled: false,
    payments_mode: "sandbox",
    min_donation_paise: 10000,
    max_donation_paise: 50000000,
    legal_entity_name: "",
    legal_registration_number: "",
    tax_exemption_claim_enabled: false,
    tax_exemption_label: "",
    fcra_authorized: false,
    platform_commission_percent: 0,
    ads_global_enabled: false,
    ads_global_kill_switch: true,
  };
}

async function fetchBackendJson<T>(path: string, revalidate = 0): Promise<T | null> {
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    const internalSecret = process.env.INTERNAL_BFF_SECRET;
    if (internalSecret && internalSecret.length >= 24) {
      headers["x-internal-bff-secret"] = internalSecret;
    }
    const res = await fetch(`${getBackendBaseUrl()}${path}`, {
      next: revalidate > 0 ? { revalidate } : { revalidate: 0 },
      cache: revalidate > 0 ? "force-cache" : "no-store",
      headers,
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getPublicConfig(): Promise<PublicConfig> {
  return (await fetchBackendJson<PublicConfig>("/api/v1/config/public", 60)) ?? getFallbackPublicConfig();
}

export async function getImpactStats(): Promise<ImpactStats | null> {
  return fetchBackendJson<ImpactStats>("/api/v1/impact/stats");
}

export async function getTransparencyReport(): Promise<TransparencyReport | null> {
  return fetchBackendJson<TransparencyReport>("/api/v1/transparency");
}

export async function getEquipmentCategories(): Promise<EquipmentCategory[]> {
  return (await fetchBackendJson<EquipmentCategory[]>("/api/v1/equipment-categories")) ?? [];
}

export async function getFighters(params: Record<string, string | undefined>): Promise<PaginatedFighters> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim().length > 0) qs.set(k, v.trim());
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return (
    (await fetchBackendJson<PaginatedFighters>(`/api/v1/fighters${suffix}`)) ?? {
      items: [],
      total: 0,
      page: 1,
      per_page: 12,
    }
  );
}

export async function getFighterProfile(slug: string): Promise<FighterProfile | null> {
  return fetchBackendJson<FighterProfile>(`/api/v1/fighters/${encodeURIComponent(slug)}`);
}

export async function getStories(): Promise<PublicStory[]> {
  return (await fetchBackendJson<PublicStory[]>("/api/v1/stories")) ?? [];
}

export async function getStory(slug: string): Promise<PublicStory | null> {
  return fetchBackendJson<PublicStory>(`/api/v1/stories/${encodeURIComponent(slug)}`);
}

export async function getPublicProofs(): Promise<PublicProof[]> {
  return (await fetchBackendJson<PublicProof[]>("/api/v1/proofs")) ?? [];
}

export async function getContentPage(slug: string): Promise<ContentPage | null> {
  return fetchBackendJson<ContentPage>(`/api/v1/pages/${encodeURIComponent(slug)}`);
}

export async function getAnnouncements(): Promise<AnnouncementItem[]> {
  const data = await fetchBackendJson<AnnouncementItem[]>("/api/v1/announcements");
  if (!Array.isArray(data)) return [];
  return [...data].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return Date.parse(b.published_at || "") - Date.parse(a.published_at || "");
  });
}
