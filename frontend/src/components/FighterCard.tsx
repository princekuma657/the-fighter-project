import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { formatInr } from "@/lib/format";
import type { FighterCardItem } from "@/lib/types";

/**
 * Apple Liquid Glass fighter card:
 * - Rounded 32px edge-to-edge portrait
 * - Floating translucent glass info overlay near the bottom
 * - Circular glass arrow button & floating equipment bubble
 * - Thin funding progress indicator & white pill sponsorship CTA
 */
export function FighterCard({ fighter }: { fighter: FighterCardItem; tone?: "dark" | "light" }) {
  const imageSrc = fighter.portrait_path || "/images/story-training.jpg";
  const pct = Math.max(0, Math.min(100, fighter.progress_percent));

  return (
    <article className="group relative aspect-[3/4] w-full overflow-hidden rounded-[32px] border border-white/[0.12] bg-[#0B0B0D] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1">
      <Link href={`/fighters/${fighter.slug}`} className="absolute inset-0 block">
        <Image
          src={imageSrc}
          alt={`${fighter.display_name}, ${fighter.boxing_category} fighter from ${fighter.public_city}, ${fighter.public_state}`}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
          aria-hidden="true"
        />
      </Link>

      {/* Floating top bubbles */}
      <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {fighter.verification_badge && (
            <span className="liquid-glass-overlay inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-[#F5F5F7]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FF453A]" aria-hidden="true" />
              Verified
            </span>
          )}
          <span className="liquid-glass-overlay inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium text-[#F5F5F7]">
            {fighter.primary_equipment || "Equipment needed"}
          </span>
        </div>

        <Link
          href={`/fighters/${fighter.slug}`}
          aria-label={`View ${fighter.display_name}`}
          className="liquid-glass-overlay pointer-events-auto inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#F5F5F7] transition-all hover:bg-[#F5F5F7] hover:text-[#050505]"
        >
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Floating Liquid Glass info panel near bottom */}
      <div className="liquid-glass-overlay absolute inset-x-3 bottom-3 z-10 rounded-[26px] p-4 sm:inset-x-4 sm:bottom-4 sm:p-5">
        <div className="text-xs text-[#C7C7CC]">
          {fighter.public_city}, {fighter.public_state} · {fighter.boxing_category}
        </div>
        <h3 className="mt-1 text-2xl font-semibold tracking-tight text-[#F5F5F7]">
          <Link href={`/fighters/${fighter.slug}`} className="hover:underline">
            {fighter.display_name}
          </Link>
        </h3>

        <div className="mt-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F5F5F7]">{formatInr(fighter.verified_raised_paise)} raised</span>
            <span className="text-[#C7C7CC]">{pct}% · {formatInr(fighter.remaining_paise)} left</span>
          </div>
          <div
            className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-white/15"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Funding progress for ${fighter.display_name}`}
          >
            <div className="progress-bar-fill h-full rounded-full bg-[#FF453A]" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <Link
          href={
            fighter.primary_campaign_id
              ? `/support?campaign=${encodeURIComponent(fighter.primary_campaign_id)}`
              : `/fighters/${fighter.slug}`
          }
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#050505] transition-all hover:bg-white active:scale-[0.98]"
        >
          Support {fighter.display_name}
        </Link>
      </div>
    </article>
  );
}
