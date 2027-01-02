import type { Metadata, Viewport } from "next";
import { Anton, Barlow_Condensed, Inter } from "next/font/google";
import { AppChrome } from "@/components/AppChrome";
import { getAnnouncements, getPublicConfig } from "@/server/api";
import "./globals.css";

const anton = Anton({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-anton",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#050505",
};

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await getPublicConfig();
  const siteUrl = (
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  ).replace(/\/$/, "");
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: `${cfg.brand_name} — ${cfg.brand_tagline}`,
      template: `%s | ${cfg.brand_name}`,
    },
    description:
      "The Fighter Project helps talented fighters in India get the equipment they need to train safely and step into the ring. Zero platform commission.",
    openGraph: {
      title: `${cfg.brand_name} — ${cfg.brand_tagline}`,
      description:
        "Built for fighters. Powered by people. Sponsor boxing gloves, shoes, headguards, and training gear directly for verified athletes.",
      type: "website",
      siteName: cfg.brand_name,
      locale: "en_IN",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [config, announcements] = await Promise.all([
    getPublicConfig(),
    getAnnouncements(),
  ]);
  return (
    <html lang="en" className={`${anton.variable} ${barlowCondensed.variable} ${inter.variable}`}>
      <body className="flex min-h-screen flex-col bg-[#050505] text-[#F5F5F7] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-full focus:bg-[#F5F5F7] focus:px-5 focus:py-2.5 focus:text-xs focus:font-semibold focus:text-[#080808]"
        >
          Skip to main content
        </a>
        <AppChrome config={config} announcements={announcements}>
          {children}
        </AppChrome>
      </body>
    </html>
  );
}
