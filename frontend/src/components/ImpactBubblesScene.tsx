"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatInr } from "@/lib/format";

export interface ImpactStatsData {
  fighters_supported: number;
  equipment_delivered: number;
  verified_donations_paise: number;
  verified_donations_count: number;
  active_campaigns: number;
}

/**
 * Quiet, editorial hairline stat row — clean tabular numbers, zero floating glass bubbles.
 */
export function ImpactBubblesScene({ stats }: { stats: ImpactStatsData | null }) {
  const items = [
    {
      label: "Fighters supported",
      value: stats ? String(stats.fighters_supported) : "—",
    },
    {
      label: "Equipment delivered",
      value: stats ? String(stats.equipment_delivered) : "—",
    },
    {
      label: "Verified support",
      value: stats ? formatInr(stats.verified_donations_paise) : "—",
    },
    {
      label: "Active campaigns",
      value: stats ? String(stats.active_campaigns) : "—",
    },
  ];

  return (
    <section
      id="impact-overview"
      aria-label="Verified impact"
      className="border-t border-white/[0.08] bg-[#080808] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <h2 className="text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
            Small contributions. Real impact.
          </h2>
          <Link href="/transparency" className="editorial-link text-sm font-medium text-[#F5F5F7]">
            View public accounts <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <dl className="mt-12 grid grid-cols-2 divide-y divide-white/[0.08] border-y border-white/[0.10] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {items.map((item) => (
            <div key={item.label} className="px-2 py-8 lg:px-8 lg:first:pl-0">
              <dt className="text-xs font-medium text-[#AEAEB2] sm:text-sm">{item.label}</dt>
              <dd className="mt-2.5 text-3xl font-semibold tabular-nums tracking-tight text-[#F5F5F7] sm:text-5xl">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-5 text-xs leading-relaxed text-[#8E8E93]">
          {!stats
            ? "Live totals appear automatically once our records service responds. No placeholder numbers are ever displayed."
            : stats.verified_donations_count === 0
              ? "No live support has been confirmed yet. Every number updates automatically from verified records."
              : `${stats.verified_donations_count} confirmed ${stats.verified_donations_count === 1 ? "support contribution" : "support contributions"} recorded so far.`}
        </p>
      </div>
    </section>
  );
}
