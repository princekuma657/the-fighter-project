"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FighterCard } from "@/components/FighterCard";
import type { FighterCardItem } from "@/lib/types";

const STANDARDS = [
  {
    num: "01",
    title: "No public sign-ups",
    body: "Athletes cannot register anonymously. Every profile goes through internal review before publishing.",
  },
  {
    num: "02",
    title: "Confirmed gyms & coaches",
    body: "We verify club affiliation and exact gear requirements matched to weight class and category.",
  },
  {
    num: "03",
    title: "Written consent required",
    body: "No portrait or story goes live without documented consent — guardian consent is mandatory for minors.",
  },
  {
    num: "04",
    title: "Equipment, never cash",
    body: "Approved orders ship from vetted suppliers directly to the athlete's training center.",
  },
];

/**
 * Clean editorial fighter showcase — natural vertical flow, zero horizontal scroll-hijacking.
 */
export function FighterGalleryScene({ fighters }: { fighters: FighterCardItem[] }) {
  return (
    <section
      aria-label="Meet the fighters"
      className="border-t border-white/[0.08] bg-[#080808] py-20 text-[#F5F5F7] sm:py-28"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <h2 className="text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
              Meet the next generation.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
              {fighters.length > 0
                ? "Every athlete listed here has been reviewed and approved with documented consent."
                : "We never invent fighter identities or use stock portraits as real athletes. Profiles appear here once verification is complete."}
            </p>
          </div>
          <Link
            href="/fighters"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808] transition-colors hover:bg-white"
          >
            Explore fighters
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {fighters.length > 0 ? (
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {fighters.map((fighter) => (
              <FighterCard key={fighter.id} fighter={fighter} />
            ))}
          </div>
        ) : (
          <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[24px] bg-[#101012] lg:col-span-5 lg:rounded-[28px]">
              <Image
                src="/images/equip-gloves.jpg"
                alt="Leather boxing gloves resting under studio lighting"
                fill
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808]/85 via-transparent to-transparent"
                aria-hidden="true"
              />
              <div className="absolute inset-x-5 bottom-5">
                <p className="text-base font-semibold text-[#F5F5F7]">
                  First verified roster coming soon.
                </p>
                <p className="mt-1 text-xs text-[#C7C7CC]">
                  Illustrative equipment photo — zero fabricated athlete profiles.
                </p>
              </div>
            </div>

            <div className="divide-y divide-white/[0.08] lg:col-span-7">
              {STANDARDS.map((item) => (
                <div key={item.num} className="flex items-start gap-5 py-5 first:pt-0 last:pb-0">
                  <span className="mt-0.5 text-xs font-semibold tabular-nums text-[#FF453A]">
                    {item.num}
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-[#F5F5F7]">{item.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#AEAEB2]">{item.body}</p>
                  </div>
                </div>
              ))}
              <div className="pt-5">
                <Link
                  href="/policies/safeguarding-policy"
                  className="editorial-link text-sm font-medium text-[#F5F5F7]"
                >
                  Read safeguarding policy <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
