"use client";

import { usePathname } from "next/navigation";
import { Footer } from "@/components/Footer";
import { MotiveStickyNote } from "@/components/MotiveStickyNote";
import { Navbar } from "@/components/Navbar";
import { ScrollProgress } from "@/components/ScrollProgress";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import type { AnnouncementItem, PublicConfig } from "@/lib/types";

/**
 * Route-aware chrome wrapper.
 * - Public editorial routes run Lenis smooth scrolling synced with GSAP ScrollTrigger.
 * - /donate, auth, /track, /donor keep native scrolling via SmoothScrollProvider route gate.
 * - /admin gets a dedicated clean white operational workspace without public pill or dark footer.
 */
export function AppChrome({
  config,
  announcements,
  children,
}: {
  config: PublicConfig;
  announcements: AnnouncementItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdmin) {
    return (
      <main id="main-content" className="min-h-screen bg-[#FFFFFF] text-[#0B0B0B]">
        {children}
      </main>
    );
  }

  return (
    <SmoothScrollProvider>
      <ScrollProgress />
      <Navbar brandName={config.brand_name} />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer config={config} />
      <MotiveStickyNote
        latestAnnouncement={announcements[0] ?? null}
        announcementCount={announcements.length}
      />
    </SmoothScrollProvider>
  );
}
