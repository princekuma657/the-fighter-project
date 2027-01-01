"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileCheck2, ShieldCheck, Users } from "lucide-react";
import { FighterCard } from "@/components/FighterCard";
import { gsap, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";
import type { FighterCardItem } from "@/lib/types";

const VERIFICATION_PANELS = [
  {
    num: "01",
    icon: ShieldCheck,
    tag: "Identity verified",
    title: "Zero public sign-ups.",
    body: "Athletes cannot register anonymously. Every fighter profile starts with an internal review before appearing publicly.",
  },
  {
    num: "02",
    icon: Users,
    tag: "Club confirmed",
    title: "Real gyms, real coaches.",
    body: "Our team verifies training club affiliation and exact equipment requirements matched to category and weight class.",
  },
  {
    num: "03",
    icon: CheckCircle2,
    tag: "Safeguarding first",
    title: "Written consent required.",
    body: "No portrait or story is published without explicit consent — and guardian consent is strictly enforced for minors.",
  },
  {
    num: "04",
    icon: FileCheck2,
    tag: "Direct delivery",
    title: "Gear, never cash.",
    body: "Equipment is purchased from vetted vendors under dual-control approval and tracked directly to the fighter's gym.",
  },
];

/**
 * SCENE C — Meet the Fighters (Scroll-Driven Horizontal Gallery)
 * - Desktop (>= 1024px): controlled vertical-scroll → horizontal track movement with ScrollTrigger pin.
 * - Real verified fighters render as translucent glass portrait cards when published.
 * - When 0 fighters are published yet, honest verification & equipment showcase panels glide horizontally
 *   so visitors experience the full cinematic gallery without fabricated athlete identities.
 * - Mobile: native smooth horizontal swipe (`snap-x snap-mandatory`).
 */
export function FighterGalleryScene({ fighters }: { fighters: FighterCardItem[] }) {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const railBarRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      registerGsapPlugins();
      const section = sectionRef.current;
      const track = trackRef.current;
      if (!section || !track || prefersReducedMotion()) return;

      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        const getDistance = () => Math.max(0, track.scrollWidth - window.innerWidth + 96);
        if (getDistance() < 40) return;

        const cards = gsap.utils.toArray<HTMLElement>(".gallery-card-item", track);

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: () => `+=${Math.round(getDistance() * 1.15)}`,
            pin: true,
            scrub: 0.65,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.to(track, { x: () => -getDistance(), ease: "none" }, 0);

        if (railBarRef.current) {
          gsap.set(railBarRef.current, { scaleX: 0, transformOrigin: "left center" });
          tl.to(railBarRef.current, { scaleX: 1, ease: "none" }, 0);
        }

        // Subtle sequential tilt/lift settle along the track
        cards.forEach((card, i) => {
          gsap.fromTo(
            card,
            { y: i % 2 === 0 ? 18 : -10 },
            {
              y: 0,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top 65%",
                end: "top -10%",
                scrub: 0.5,
              },
            },
          );
        });
      });

      return () => mm.revert();
    },
    { scope: sectionRef, dependencies: [fighters.length] },
  );

  return (
    <section
      ref={sectionRef}
      aria-label="Meet the fighters"
      className="relative overflow-hidden bg-[#080808] py-20 text-[#F5F5F7] lg:flex lg:min-h-[100svh] lg:flex-col lg:justify-center lg:py-16"
    >
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.18]"
        aria-hidden="true"
      >
        <Image
          src="/images/story-training.jpg"
          alt=""
          fill
          sizes="100vw"
          className="atmospheric-photo-mask object-cover object-center grayscale"
        />
      </div>

      {/* Horizontal Scrolling Rail */}
      <div className="relative z-10 w-full overflow-x-auto pb-4 lg:overflow-hidden lg:pb-0">
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory items-stretch gap-5 px-5 sm:px-8 lg:w-max lg:snap-none lg:gap-7 lg:px-14"
        >
          {/* Opening Editorial Panel */}
          <div className="flex w-[86vw] max-w-[420px] shrink-0 snap-start flex-col justify-between py-4 lg:w-[400px] lg:pr-6">
            <div>
              <p className="text-xs font-medium text-[#FF453A]">Verified athletes</p>
              <h2 className="mt-2.5 text-4xl font-semibold leading-[1.03] tracking-tight text-[#F5F5F7] sm:text-5xl">
                Meet the next generation.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
                {fighters.length > 0
                  ? "Every fighter shown here has been independently verified by our team with written consent."
                  : "We never invent fighter identities or use stock portraits as real beneficiaries. Swipe through how every athlete is verified before going live."}
              </p>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/fighters"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97]"
              >
                Explore all fighters
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/policies/safeguarding-policy"
                className="liquid-glass-overlay inline-flex h-11 items-center rounded-full px-5 text-xs font-medium text-[#F5F5F7] hover:bg-white/[0.12]"
              >
                Safeguarding
              </Link>
            </div>
          </div>

          {fighters.length > 0 ? (
            fighters.map((fighter) => (
              <div
                key={fighter.id}
                className="gallery-card-item w-[82vw] max-w-[380px] shrink-0 snap-start lg:w-[370px]"
              >
                <FighterCard fighter={fighter} />
              </div>
            ))
          ) : (
            <>
              {/* Decorative Equipment Frame (clearly labeled, never a fictional fighter) */}
              <div className="gallery-card-item relative aspect-[3/4] w-[82vw] max-w-[370px] shrink-0 snap-start overflow-hidden rounded-[32px] border border-white/[0.12] bg-[#101012] lg:h-[480px] lg:w-[360px] lg:aspect-auto">
                <Image
                  src="/images/equip-gloves.jpg"
                  alt="Decorative photograph of crimson leather boxing gloves"
                  fill
                  sizes="(max-width: 1024px) 82vw, 360px"
                  className="object-cover"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808]/92 via-[#080808]/25 to-transparent"
                  aria-hidden="true"
                />
                <span className="liquid-glass-overlay absolute left-4 top-4 rounded-full px-3 py-1 text-[11px] font-medium text-[#F5F5F7]">
                  Equipment showcase
                </span>
                <div className="liquid-glass-overlay absolute inset-x-4 bottom-4 rounded-[26px] p-5">
                  <p className="text-xs font-medium text-[#FF453A]">Verification in progress</p>
                  <h3 className="mt-1 text-xl font-semibold text-[#F5F5F7]">
                    Real fighter profiles arrive soon.
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#C7C7CC]">
                    Illustrative boxing gear shown here — zero fabricated athlete profiles.
                  </p>
                </div>
              </div>

              {VERIFICATION_PANELS.map((panel) => {
                const Icon = panel.icon;
                return (
                  <article
                    key={panel.num}
                    className="gallery-card-item liquid-glass flex w-[80vw] max-w-[340px] shrink-0 snap-start flex-col justify-between rounded-[32px] p-7 lg:h-[480px] lg:w-[330px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-[#F5F5F7]">
                        <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-[#FF453A]">
                        {panel.num}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#8E8E93]">{panel.tag}</p>
                      <h3 className="mt-2 text-2xl font-semibold tracking-tight text-[#F5F5F7]">
                        {panel.title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC]">{panel.body}</p>
                    </div>
                  </article>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* Desktop Horizontal Progress Indicator */}
      <div className="relative z-10 mx-auto mt-10 hidden w-full max-w-[1280px] items-center justify-between gap-6 px-8 lg:flex">
        <span className="text-xs text-[#8E8E93]">Scroll to glide through the gallery</span>
        <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/[0.10]">
          <div ref={railBarRef} className="h-full w-full bg-[#FF453A]" />
        </div>
        <span className="text-xs text-[#C7C7CC]">
          {fighters.length > 0 ? `${fighters.length} published` : "4 verification standards"}
        </span>
      </div>
    </section>
  );
}
