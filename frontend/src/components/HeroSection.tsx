"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface HeroSectionProps {
  brandName: string;
  livePaymentsEnabled: boolean;
}

/**
 * Editorial campaign hero — solid iconic red-lit framing with oversized FIGHT FOR
 * lettering behind the cutout boxer. Clean, fast, zero scroll-hijacking.
 */
export function HeroSection({ brandName, livePaymentsEnabled }: HeroSectionProps) {
  return (
    <section
      aria-label="Campaign Hero"
      className="hero-ambient-spotlight relative flex min-h-[100svh] w-full flex-col justify-end overflow-hidden bg-[#080808] pt-24"
    >
      <div
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.16] mix-blend-luminosity"
        aria-hidden="true"
      >
        <Image
          src="/images/hero-ring.jpg"
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-center"
        />
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 top-[15%] z-10 flex select-none flex-col items-center justify-center px-2 text-center sm:top-[13%] lg:top-[11%]"
        aria-hidden="true"
      >
        <span className="font-poster block w-full text-[clamp(4.9rem,27vw,22rem)] uppercase leading-[0.83] tracking-[-0.025em] text-[#F5F5F7]/95 sm:text-[clamp(4.8rem,22.5vw,22rem)]">
          FIGHT
        </span>
        <span className="font-poster block w-full text-[clamp(4.9rem,27vw,22rem)] uppercase leading-[0.83] tracking-[-0.025em] text-[#F5F5F7]/95 sm:text-[clamp(4.8rem,22.5vw,22rem)]">
          FOR
        </span>
      </div>

      <h1 className="sr-only">
        {brandName} — Fight For the next generation of fighters. Their fight. Your impact.
      </h1>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 mx-auto flex h-[79svh] max-h-[940px] w-full max-w-[920px] items-end justify-center sm:h-[84svh] lg:h-[89svh]">
        <div className="relative h-full w-full">
          <Image
            src="/images/boxer-hero.webp"
            alt="Illustrative editorial boxing campaign silhouette in guard stance wearing black gloves with dark crimson tape"
            fill
            priority
            sizes="(max-width: 640px) 100vw, (max-width: 1200px) 80vw, 920px"
            className="object-contain object-bottom drop-shadow-[0_32px_60px_rgba(0,0,0,0.72)]"
          />
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[25] h-[52%] bg-gradient-to-t from-[#080808] via-[#080808]/60 to-transparent"
        aria-hidden="true"
      />

      <div className="relative z-30 mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-5 pb-8 sm:gap-6 sm:px-8 sm:pb-10 lg:flex-row lg:items-end lg:justify-between lg:pb-12">
        <div className="max-w-md">
          <p className="text-xs font-medium tracking-[0.04em] text-[#F5F5F7]/90">
            The next generation of fighters.
          </p>
          <p className="mt-1.5 font-display text-[2.25rem] font-extrabold uppercase leading-[0.94] text-[#F5F5F7] sm:text-5xl">
            Their Fight. Your Impact.
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-[#E5E5EA] sm:text-[15px]">
            Give talented fighters the equipment they need to step into the ring.
          </p>
        </div>

        <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <Link
            href="/fighters"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-7 text-sm font-semibold text-[#080808] shadow-lg transition-colors hover:bg-white active:scale-[0.98]"
          >
            Support a Fighter
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/stories"
            className="liquid-glass-overlay inline-flex h-12 items-center justify-center rounded-full px-7 text-sm font-semibold text-[#F5F5F7] transition-colors hover:bg-white/15 active:scale-[0.98]"
          >
            Explore Stories
          </Link>
        </div>
      </div>

      <div className="relative z-30 mx-auto flex w-full max-w-[1280px] items-center justify-between px-5 pb-5 text-[11px] text-[#C7C7CC]/80 sm:px-8">
        <span>
          {livePaymentsEnabled
            ? "Built for fighters. Powered by people."
            : "Built for fighters. Powered by people. · Sandbox preview — live support not yet enabled."}
        </span>
      </div>
    </section>
  );
}
