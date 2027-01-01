"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, HeartHandshake, PackageCheck, Target, Users } from "lucide-react";
import { ImpactCounter } from "@/components/ImpactCounter";
import { gsap, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

export interface ImpactStatsData {
  fighters_supported: number;
  equipment_delivered: number;
  verified_donations_paise: number;
  verified_donations_count: number;
  active_campaigns: number;
}

/**
 * SCENE E — Impact (Translucent Glass Bubbles with Independent Scrubbed Drift + Anime.js Counters)
 *   - Background atmospheric monochrome ring scales softly
 *   - Alternating glass bubbles glide into a crisp horizontal baseline as you scroll in
 *   - Anime.js animates ONLY genuine backend-provided numbers (honest "—" when offline)
 */
export function ImpactBubblesScene({ stats }: { stats: ImpactStatsData | null }) {
  const sectionRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      registerGsapPlugins();
      const section = sectionRef.current;
      if (!section || prefersReducedMotion()) return;

      const bubbles = gsap.utils.toArray<HTMLElement>(".impact-bubble-node", section);
      if (bubbles.length > 0) {
        bubbles.forEach((b, i) => {
          gsap.fromTo(
            b,
            { y: i % 2 === 0 ? 46 : 74, scale: 0.94 },
            {
              y: 0,
              scale: 1,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top 90%",
                end: "center 55%",
                scrub: 0.55,
              },
            },
          );
        });
      }

      if (bgRef.current) {
        gsap.fromTo(
          bgRef.current,
          { scale: 1.12 },
          {
            scale: 1.0,
            ease: "none",
            scrollTrigger: {
              trigger: section,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.6,
            },
          },
        );
      }
    },
    { scope: sectionRef },
  );

  const cards = [
    {
      label: "Fighters supported",
      value: stats ? stats.fighters_supported : null,
      isPaiseInr: false,
      icon: Users,
    },
    {
      label: "Equipment delivered",
      value: stats ? stats.equipment_delivered : null,
      isPaiseInr: false,
      icon: PackageCheck,
    },
    {
      label: "Verified support",
      value: stats ? stats.verified_donations_paise : null,
      isPaiseInr: true,
      icon: HeartHandshake,
    },
    {
      label: "Active campaigns",
      value: stats ? stats.active_campaigns : null,
      isPaiseInr: false,
      icon: Target,
    },
  ];

  return (
    <section
      id="impact-overview"
      ref={sectionRef}
      aria-label="Verified impact"
      className="relative overflow-hidden bg-[#080808] py-24 sm:py-32"
    >
      <div
        ref={bgRef}
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.22]"
        aria-hidden="true"
      >
        <Image
          src="/images/hero-ring.jpg"
          alt=""
          fill
          sizes="100vw"
          className="atmospheric-photo-mask object-cover object-center grayscale"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#FF453A]">Verified impact</p>
            <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
              Small contributions. Real impact.
            </h2>
          </div>
          <Link href="/transparency" className="editorial-link text-sm font-medium text-[#F5F5F7]">
            View public accounts <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-12 grid grid-cols-2 items-stretch gap-3.5 sm:gap-5 lg:grid-cols-4">
          {cards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="impact-bubble-node liquid-glass liquid-glass-interactive flex h-full w-full flex-col justify-between rounded-[28px] p-5 hover:-translate-y-1 sm:p-7"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.06] text-[#F5F5F7]">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="mt-8 sm:mt-10">
                  <div className="text-3xl font-semibold tabular-nums tracking-tight text-[#F5F5F7] sm:text-5xl">
                    <ImpactCounter value={item.value} isPaiseInr={item.isPaiseInr} />
                  </div>
                  <div className="mt-2 text-xs font-medium text-[#C7C7CC] sm:text-sm">
                    {item.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-xs leading-relaxed text-[#8E8E93]">
          {!stats
            ? "Live totals appear here automatically once our records service responds. No placeholder numbers are ever displayed."
            : stats.verified_donations_count === 0
              ? "No live support has been confirmed yet. Every counter updates automatically from verified records."
              : `${stats.verified_donations_count} confirmed ${stats.verified_donations_count === 1 ? "support contribution" : "support contributions"} recorded so far.`}
        </p>
      </div>
    </section>
  );
}
