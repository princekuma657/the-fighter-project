import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  ).replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/fighters", "/impact", "/how-it-works", "/transparency", "/about", "/stories", "/announcements", "/policies"],
        // Do NOT list private admin path inside public robots.txt; X-Robots-Tag noindex header protects it.
        disallow: ["/donor", "/track", "/support", "/donate", "/login", "/register", "/forgot-password", "/reset-password", "/api/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
