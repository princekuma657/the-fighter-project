"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";

interface HeroSectionProps {
  brandName: string;
  livePaymentsEnabled: boolean;
}

/**
 * Approved vivid-red layered hero composition:
 *   Layer 1 (z-0)  : Solid vivid campaign red (#FF0808)
 *   Layer 2 (z-10) : Oversized white condensed HTML typography ("FIGHT FOR")
 *   Layer 3 (z-20) : Real transparent RGBA boxer cutout overlapping the lettering
 *   Layer 4 (z-30) : Foreground story copy, pill CTAs, and minimal scroll indicator
 *   Layer 5 (z-50) : Translucent black floating iOS bubble navbar
 */
export function HeroSection({ brandName, livePaymentsEnabled }: HeroSectionProps) {
  const containerRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  const textY = useTransform(scrollYProgress, [0, 1], [0, -68]);
  const boxerY = useTransform(scrollYProgress, [0, 1], [0, 36]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.78], [1, 0.12]);

  return (
    <section
      ref={containerRef}
      aria-label="Campaign Hero"
      className="relative flex min-h-[100svh] w-full flex-col justify-end overflow-hidden bg-[#FF0808] pt-24"
    >
      <div className="pointer-events-none absolute inset-0 z-0 bg-[#FF0808]" aria-hidden="true" />

      {/* Layer 2: Oversized white typography placed cleanly below floating navbar, tuned for mobile */}
      <motion.div
        style={{ y: textY }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-x-0 top-[15%] z-10 flex select-none flex-col items-center justify-center px-2 text-center sm:top-[13%] lg:top-[12%]"
        aria-hidden="true"
      >
        <span className="font-poster block w-full text-[clamp(4.9rem,27vw,22rem)] uppercase leading-[0.83] tracking-[-0.025em] text-white sm:text-[clamp(4.8rem,22.5vw,22rem)]">
          FIGHT
        </span>
        <span className="font-poster block w-full text-[clamp(4.9rem,27vw,22rem)] uppercase leading-[0.83] tracking-[-0.025em] text-white sm:text-[clamp(4.8rem,22.5vw,22rem)]">
          FOR
        </span>
      </motion.div>

      <h1 className="sr-only">
        {brandName} — Fight For the next generation of fighters. Their fight. Your impact.
      </h1>

      {/* Layer 3: Transparent RGBA boxer cutout overlapping the lettering */}
      <motion.div
        style={{ y: boxerY }}
        initial={{ opacity: 0, y: 38 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.85, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 mx-auto flex h-[79svh] max-h-[940px] w-full max-w-[900px] items-end justify-center sm:h-[84svh] lg:h-[89svh]"
      >
        <div className="relative h-full w-full">
          <Image
            src="/images/boxer-hero.webp"
            alt="Illustrative editorial boxing campaign silhouette in guard stance wearing black gloves with dark crimson tape"
            fill
            priority
            sizes="(max-width: 640px) 100vw, (max-width: 1200px) 80vw, 900px"
            className="object-contain object-bottom drop-shadow-[0_28px_50px_rgba(8,8,8,0.42)]"
          />
        </div>
      </motion.div>

      {/* Bottom scrim fading continuously into the #050505 Liquid Glass canvas */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[25] h-[48%] bg-gradient-to-t from-[#050505] via-[#050505]/52 to-transparent"
        aria-hidden="true"
      />

      {/* Layer 4: Foreground story copy & iOS pill CTAs */}
      <motion.div
        style={{ opacity: contentOpacity }}
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-30 mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-5 pb-8 sm:gap-6 sm:px-8 sm:pb-10 lg:flex-row lg:items-end lg:justify-between lg:pb-12"
      >
        <div className="max-w-md">
          <p className="text-xs font-medium tracking-[0.04em] text-white/90">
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
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-7 text-sm font-semibold text-[#050505] shadow-lg transition-all hover:bg-white active:scale-[0.97]"
          >
            Support a Fighter
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/stories"
            className="liquid-glass-overlay inline-flex h-12 items-center justify-center rounded-full px-7 text-sm font-semibold text-[#F5F5F7] transition-all hover:bg-white/15 active:scale-[0.97]"
          >
            Explore Stories
          </Link>
        </div>
      </motion.div>

      <div className="relative z-30 mx-auto flex w-full max-w-[1280px] items-center justify-between px-5 pb-5 text-[11px] text-white/75 sm:px-8">
        <span>
          {livePaymentsEnabled
            ? "Built for fighters. Powered by people."
            : "Built for fighters. Powered by people. · Sandbox preview — live payments not yet enabled."}
        </span>
        <a
          href="#impact-overview"
          aria-label="Scroll to impact overview"
          className="hidden items-center gap-2 text-white/80 hover:text-white sm:inline-flex"
        >
          <span>Scroll</span>
          <span className="scroll-indicator-line inline-block h-4 w-[1.5px] rounded-full bg-white" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
