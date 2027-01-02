import type { NextConfig } from "next";

const baseSecurityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  {
    key: "Content-Security-Policy",
    // Strict baseline CSP — third-party AdSense hosts are NEVER allowed globally here;
    // when approved and enabled on allowed editorial pages only, ad scripts require explicit opt-in config.
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self'",
    ].join("; "),
  },
];

const privateNoReferrerHeaders = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "no-store, private" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
  },
  async headers() {
    return [
      { source: "/(.*)", headers: baseSecurityHeaders },
      { source: "/admin", headers: privateNoReferrerHeaders },
      { source: "/admin/:path*", headers: privateNoReferrerHeaders },
      { source: "/donor", headers: privateNoReferrerHeaders },
      { source: "/donor/:path*", headers: privateNoReferrerHeaders },
      { source: "/track", headers: privateNoReferrerHeaders },
      { source: "/track/:path*", headers: privateNoReferrerHeaders },
      { source: "/support", headers: privateNoReferrerHeaders },
      { source: "/support/:path*", headers: privateNoReferrerHeaders },
      { source: "/donate", headers: privateNoReferrerHeaders },
      { source: "/donate/:path*", headers: privateNoReferrerHeaders },
      { source: "/login", headers: privateNoReferrerHeaders },
      { source: "/register", headers: privateNoReferrerHeaders },
      { source: "/reset-password", headers: privateNoReferrerHeaders },
    ];
  },
};

export default nextConfig;
