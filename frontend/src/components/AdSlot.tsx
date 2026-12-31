"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isAdPathPermitted } from "@/lib/format";

interface AdPlacement {
  placement_key: string;
  provider_code: string;
  publisher_id: string;
  ad_slot_id: string;
  show_desktop: boolean;
  show_mobile: boolean;
  require_consent: boolean;
  reserved_height_px: number;
}

export function AdSlot({
  placementKey,
}: {
  placementKey: "directory_sidebar" | "story_footer" | "public_content_footer";
}) {
  const pathname = usePathname();
  const [slot, setSlot] = useState<AdPlacement | null>(null);
  const [consentGiven, setConsentGiven] = useState(false);

  useEffect(() => {
    if (!isAdPathPermitted(pathname)) return;
    let cancelled = false;
    fetch(`/api/bff/ads/config?path=${encodeURIComponent(pathname)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { enabled?: boolean; placements?: AdPlacement[] } | null) => {
        if (cancelled || !data?.enabled || !data.placements) return;
        const found = data.placements.find((p) => p.placement_key === placementKey);
        if (found) setSlot(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname, placementKey]);

  if (!slot || !isAdPathPermitted(pathname)) return null;

  return (
    <aside
      aria-label="Advertisement"
      className={`liquid-glass rounded-[28px] p-4 ${slot.show_mobile ? "" : "hidden lg:block"}`}
      style={{ minHeight: slot.reserved_height_px }}
    >
      <div className="mb-3 flex items-center justify-between text-[11px] font-medium text-[#8E8E93]">
        <span>Advertisement</span>
        <span>Supports operations</span>
      </div>
      {slot.require_consent && !consentGiven ? (
        <div className="flex flex-col items-start gap-3 py-3 text-xs text-[#AEAEB2]">
          <p>Ads remain paused until you consent to non-essential display cookies.</p>
          <button
            type="button"
            onClick={() => setConsentGiven(true)}
            className="rounded-full border border-white/[0.16] px-4 py-1.5 text-xs font-medium text-[#F5F5F7]"
          >
            Allow ad slot
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-2xl border border-dashed border-white/[0.14] py-10 text-center text-xs text-[#8E8E93]">
          Approved AdSense slot ({slot.publisher_id} / {slot.ad_slot_id}).
        </div>
      )}
    </aside>
  );
}
