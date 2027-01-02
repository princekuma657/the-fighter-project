"use client";

import { Footer } from "@/components/Footer";
import { MotiveStickyNote } from "@/components/MotiveStickyNote";
import { Navbar } from "@/components/Navbar";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import type { AnnouncementItem, PublicConfig } from "@/lib/types";

/**
 * Unified public chrome.
 * Authorized staff console renders full-viewport (`fixed inset-0 z-[70]`), while any
 * unauthenticated request to /admin falls straight through to the identical public 404.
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
  return (
    <SmoothScrollProvider>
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
