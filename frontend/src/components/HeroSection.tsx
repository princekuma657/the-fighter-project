"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { gsap, SplitText, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

interface HeroSectionProps {
  brandName: string;
  livePaymentsEnabled: boolean;
}

/**
 * SCENE A — Signature Opening (Continuous Scrubbed Depth + Independent Letter Layers)
 *   - "FIGHT" drifts left & upward, "FOR" drifts right & upward (layer separation)
 *   - Fighter cutout gradually enlarges & counter-drifts forward
 *   - Ambient crimson ring texture zooms softly in the background
 *   - Foreground copy glides away seamlessly into Scene B (#080808)
 */
export function HeroSection({ brandName, livePaymentsEnabled }: HeroSectionProps) {
  const containerRef = useRef<HTMLElement>(null);
  const bgRingRef = useRef<HTMLDivElement>(null);
  const wordFightRef = useRef<HTMLSpanElement>(null);
  const wordForRef = useRef<HTMLSpanElement>(null);
  const boxerLayerRef = useRef<HTMLDivElement>(null);
  const copyLayerRef = useRef<HTMLDivElement>(null);
  const headlineRef = useRef<HTMLParagraphElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      registerGsapPlugins();
      const container = containerRef.current;
      const wordFight = wordFightRef.current;
      const wordFor = wordForRef.current;
      const boxerLayer = boxerLayerRef.current;
      const copyLayer = copyLayerRef.current;
      const headlineEl = headlineRef.current;
      const bgRing = bgRingRef.current;
      const scrim = scrimRef.current;
      if (!container || !wordFight || !wordFor || !boxerLayer || !copyLayer) return;

      if (prefersReducedMotion()) return;

      let splitHeadline: SplitText | null = null;
      const mm = gsap.matchMedia();

      // Immediate crisp opening settle (no artificial loader, boxer always visible on frame 1)
      const introTl = gsap.timeline({ defaults: { ease: "power4.out" } });
      introTl
        .from(
          [wordFight, wordFor],
          {
            yPercent: 18,
            scale: 0.96,
            opacity: 0.45,
            duration: 0.72,
            stagger: 0.08,
            clearProps: "transform,opacity",
          },
          0,
        )
        .from(
          boxerLayer,
          {
            y: 26,
            scale: 1.05,
            opacity: 0.85,
            duration: 0.85,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
          0,
        );

      if (headlineEl) {
        splitHeadline = SplitText.create(headlineEl, {
          type: "words",
          wordsClass: "inline-block",
        });
        introTl.from(
          splitHeadline.words,
          {
            yPercent: 52,
            opacity: 0,
            duration: 0.6,
            stagger: 0.045,
            ease: "power3.out",
          },
          0.16,
        );
      }

      introTl.from(
        copyLayer.querySelectorAll(".hero-meta-in"),
        {
          y: 16,
          opacity: 0,
          duration: 0.58,
          stagger: 0.06,
          ease: "power3.out",
          clearProps: "transform,opacity",
        },
        0.22,
      );

      // Continuous scrubbed scroll exit — independent layer separation!
      mm.add(
        {
          isDesktop: "(min-width: 1024px)",
          isMobile: "(max-width: 1023px)",
        },
        (context) => {
          const isDesktop = Boolean(context.conditions?.isDesktop);
          const scrubTl = gsap.timeline({
            scrollTrigger: {
              trigger: container,
              start: "top top",
              end: "bottom top",
              scrub: 0.5,
              invalidateOnRefresh: true,
            },
          });

          scrubTl
            .to(
              wordFight,
              {
                xPercent: isDesktop ? -16 : -9,
                yPercent: isDesktop ? -34 : -18,
                opacity: 0.18,
                ease: "none",
              },
              0,
            )
            .to(
              wordFor,
              {
                xPercent: isDesktop ? 16 : 9,
                yPercent: isDesktop ? -18 : -10,
                opacity: 0.12,
                ease: "none",
              },
              0,
            )
            .to(
              boxerLayer,
              {
                scale: isDesktop ? 1.18 : 1.09,
                yPercent: isDesktop ? 5 : 4,
                ease: "none",
              },
              0,
            )
            .to(
              copyLayer,
              {
                yPercent: isDesktop ? -36 : -22,
                opacity: 0,
                ease: "none",
              },
              0,
            );

          if (bgRing) {
            scrubTl.to(bgRing, { scale: 1.22, opacity: 0.03, ease: "none" }, 0);
          }
          if (scrim) {
            scrubTl.to(scrim, { opacity: 1, ease: "none" }, 0);
          }
        },
      );

      return () => {
        splitHeadline?.revert();
        mm.revert();
      };
    },
    { scope: containerRef },
  );

  return (
    <section
      ref={containerRef}
      aria-label="Campaign Hero"
      className="hero-ambient-spotlight relative flex min-h-[100svh] w-full flex-col justify-end overflow-hidden bg-[#080808] pt-24"
    >
      {/* Layer 1: Subtle ambient boxing ring texture zooming softly on scroll */}
      <div
        ref={bgRingRef}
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

      {/* Layer 2: Oversized typography separating into two independent horizontal/vertical layers */}
      <div
        className="pointer-events-none absolute inset-x-0 top-[15%] z-10 flex select-none flex-col items-center justify-center px-2 text-center sm:top-[13%] lg:top-[11%]"
        aria-hidden="true"
      >
        <span
          ref={wordFightRef}
          className="font-poster block w-full text-[clamp(4.9rem,27vw,22rem)] uppercase leading-[0.83] tracking-[-0.025em] text-[#F5F5F7]/95 sm:text-[clamp(4.8rem,22.5vw,22rem)]"
        >
          FIGHT
        </span>
        <span
          ref={wordForRef}
          className="font-poster block w-full text-[clamp(4.9rem,27vw,22rem)] uppercase leading-[0.83] tracking-[-0.025em] text-[#F5F5F7]/95 sm:text-[clamp(4.8rem,22.5vw,22rem)]"
        >
          FOR
        </span>
      </div>

      <h1 className="sr-only">
        {brandName} — Fight For the next generation of fighters. Their fight. Your impact.
      </h1>

      {/* Layer 3: High-resolution transparent RGBA cutout enlarging gently forward */}
      <div
        ref={boxerLayerRef}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 mx-auto flex h-[79svh] max-h-[940px] w-full max-w-[920px] origin-bottom items-end justify-center sm:h-[84svh] lg:h-[89svh]"
      >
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

      {/* Static base bottom vignette + dynamic exit fade into Scene B (#080808) */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[25] h-[52%] bg-gradient-to-t from-[#080808] via-[#080808]/60 to-transparent"
        aria-hidden="true"
      />
      <div
        ref={scrimRef}
        className="pointer-events-none absolute inset-0 z-[26] bg-[#080808] opacity-0"
        aria-hidden="true"
      />

      {/* Layer 4: Foreground copy & pill CTAs */}
      <div
        ref={copyLayerRef}
        className="relative z-30 mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-5 pb-8 sm:gap-6 sm:px-8 sm:pb-10 lg:flex-row lg:items-end lg:justify-between lg:pb-12"
      >
        <div className="max-w-md">
          <p className="hero-meta-in text-xs font-medium tracking-[0.04em] text-[#F5F5F7]/90">
            The next generation of fighters.
          </p>
          <p
            ref={headlineRef}
            className="mt-1.5 font-display text-[2.25rem] font-extrabold uppercase leading-[0.94] text-[#F5F5F7] sm:text-5xl"
          >
            Their Fight. Your Impact.
          </p>
          <p className="hero-meta-in mt-2.5 text-sm leading-relaxed text-[#E5E5EA] sm:text-[15px]">
            Give talented fighters the equipment they need to step into the ring.
          </p>
        </div>

        <div className="hero-meta-in flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <Link
            href="/fighters"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-7 text-sm font-semibold text-[#080808] shadow-lg transition-all hover:bg-white active:scale-[0.97]"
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
      </div>

      <div className="relative z-30 mx-auto flex w-full max-w-[1280px] items-center justify-between px-5 pb-5 text-[11px] text-[#C7C7CC]/80 sm:px-8">
        <span>
          {livePaymentsEnabled
            ? "Built for fighters. Powered by people."
            : "Built for fighters. Powered by people. · Sandbox preview — live support not yet enabled."}
        </span>
        <a
          href="#inside-the-ring"
          aria-label="Scroll to Inside the Ring"
          className="hidden items-center gap-2 text-[#E5E5EA]/85 hover:text-white sm:inline-flex"
        >
          <span>Scroll</span>
          <span className="scroll-indicator-line inline-block h-4 w-[1.5px] rounded-full bg-white" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
