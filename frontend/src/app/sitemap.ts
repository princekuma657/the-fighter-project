import type { MetadataRoute } from "next";
import { getFighters, getStories } from "@/server/api";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  ).replace(/\/$/, "");
  const [fighters, stories] = await Promise.all([
    getFighters({ per_page: "50" }),
    getStories(),
  ]);

  const staticRoutes = [
    "",
    "/fighters",
    "/impact",
    "/how-it-works",
    "/transparency",
    "/about",
    "/stories",
    "/announcements",
    "/policies/donation-policy",
    "/policies/refund-policy",
    "/policies/privacy-policy",
    "/policies/terms-of-use",
    "/policies/safeguarding-policy",
    "/policies/advertisement-disclosure",
  ].map((p) => ({ url: `${siteUrl}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 }));

  const fighterRoutes = fighters.items.map((f) => ({
    url: `${siteUrl}/fighters/${f.slug}`,
    changeFrequency: "daily" as const,
    priority: 0.9,
  }));

  const storyRoutes = stories.map((s) => ({
    url: `${siteUrl}/stories/${s.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [...staticRoutes, ...fighterRoutes, ...storyRoutes];
}
