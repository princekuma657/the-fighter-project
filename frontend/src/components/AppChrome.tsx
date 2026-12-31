"use client";

import { usePathname } from "next/navigation";
import { MotionConfig } from "motion/react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ScrollProgress } from "@/components/ScrollProgress";
import type { PublicConfig } from "@/lib/types";

/**
 * Route-aware chrome wrapper.
 * - Public & donor routes get the floating iOS pill navbar + editorial footer.
 * - /admin gets a dedicated clean white compact workspace without public pill overlap or dark footer.
 */
export function AppChrome({
  config,
  children,
}: {
  config: PublicConfig;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdmin) {
    return (
      <MotionConfig reducedMotion="user">
        <main id="main-content" className="min-h-screen bg-[#FFFFFF] text-[#0B0B0B]">
          {children}
        </main>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <ScrollProgress />
      <Navbar brandName={config.brand_name} />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer config={config} />
    </MotionConfig>
  );
}
