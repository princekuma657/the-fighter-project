"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { EquipmentShowcase, type ShowcaseItem } from "@/components/EquipmentShowcase";
import { gsap, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

/**
 * SCENE D — Equipment Storytelling Theatre
 *   - Desktop (>= 1024px): pinned stage where isolated studio equipment photographs
 *     enter sequentially via vertical/diagonal clip-path masks with subtle rotational/scale depth
 *     while supporting copy updates smoothly in sync — zero WebGL!
 *   - Mobile (< 1024px) & reduced-motion: renders the interactive GSAP Flip EquipmentShowcase directly.
 */
export function EquipmentStoryScene({ items }: { items: ShowcaseItem[] }) {
  const pinRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useGSAP(
    () => {
      registerGsapPlugins();
      const stage = pinRef.current;
      if (!stage || items.length === 0 || prefersReducedMotion()) return;

      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        const imgs = gsap.utils.toArray<HTMLElement>(".equip-mask-frame", stage);
        const panels = gsap.utils.toArray<HTMLElement>(".equip-copy-stage", stage);
        const firstImg = imgs[0];
        const firstPanel = panels[0];
        if (!firstImg || !firstPanel) return;

        // Initial resting state: product 01 crisp & framed
        gsap.set(imgs, {
          clipPath: "inset(100% 0% 0% 0% round 28px)",
          scale: 1.09,
          rotation: 1.5,
          opacity: 1,
          zIndex: 1,
        });
        gsap.set(firstImg, {
          clipPath: "inset(0% 0% 0% 0% round 28px)",
          scale: 1.0,
          rotation: 0,
          zIndex: 2,
        });
        gsap.set(panels, { opacity: 0, y: 28, pointerEvents: "none" });
        gsap.set(firstPanel, { opacity: 1, y: 0, pointerEvents: "auto" });
        if (progressRef.current) {
          gsap.set(progressRef.current, { scaleX: 0, transformOrigin: "left center" });
        }

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stage,
            start: "top top",
            end: `+=${(items.length - 1) * 85}%`,
            pin: true,
            scrub: 0.6,
            anticipatePin: 1,
            onUpdate: (self) => {
              const idx = Math.min(items.length - 1, Math.round(self.progress * (items.length - 1)));
              setActiveIdx(idx);
            },
          },
        });

        if (progressRef.current) {
          tl.to(progressRef.current, { scaleX: 1, ease: "none", duration: items.length - 1 }, 0);
        }

        for (let i = 0; i < items.length - 1; i++) {
          const curImg = imgs[i];
          const nextImg = imgs[i + 1];
          const curPanel = panels[i];
          const nextPanel = panels[i + 1];
          if (!curImg || !nextImg || !curPanel || !nextPanel) continue;

          gsap.set(nextImg, { zIndex: i + 3 });

          tl.to(curPanel, { opacity: 0, y: -26, pointerEvents: "none", duration: 0.4, ease: "power2.in" }, i + 0.25)
            .fromTo(
              nextPanel,
              { opacity: 0, y: 28, pointerEvents: "none" },
              { opacity: 1, y: 0, pointerEvents: "auto", duration: 0.42, ease: "power3.out" },
              i + 0.45,
            )
            .to(curImg, { scale: 0.94, rotation: -1.4, duration: 0.72, ease: "power2.inOut" }, i + 0.2)
            .to(
              nextImg,
              {
                clipPath: "inset(0% 0% 0% 0% round 28px)",
                scale: 1.0,
                rotation: 0,
                duration: 0.78,
                ease: "power3.inOut",
              },
              i + 0.2,
            );
        }
      });

      return () => mm.revert();
    },
    { scope: pinRef, dependencies: [items.length] },
  );

  return (
    <section
      aria-label="Equipment storytelling"
      className="relative overflow-hidden bg-[#080808] text-[#F5F5F7]"
    >
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.12]"
        aria-hidden="true"
      >
        <Image
          src="/images/equip-shoes.jpg"
          alt=""
          fill
          sizes="100vw"
          className="atmospheric-photo-mask object-cover object-center grayscale"
        />
      </div>

      {/* Desktop Pinned Masked Product Theatre */}
      <div
        ref={pinRef}
        className="relative z-10 hidden min-h-[100svh] items-center lg:flex"
      >
        <div className="mx-auto w-full max-w-[1280px] px-8 py-20">
          <div className="mb-8 flex items-end justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[#FF453A]">Direct gear sponsorship</p>
              <h2 className="mt-1.5 text-5xl font-semibold tracking-tight text-[#F5F5F7]">
                Built for the ring.
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-[#C7C7CC]">
              <span className="tabular-nums text-[#F5F5F7]">
                0{activeIdx + 1} / 0{items.length}
              </span>
              <div className="h-[2px] w-32 overflow-hidden rounded-full bg-white/[0.15]">
                <div ref={progressRef} className="h-full w-full bg-[#FF453A]" />
              </div>
            </div>
          </div>

          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Copy column */}
            <div className="relative min-h-[340px] lg:col-span-5">
              {items.map((item, idx) => (
                <div
                  key={item.slug}
                  aria-hidden={idx !== activeIdx}
                  className="equip-copy-stage absolute inset-0 flex flex-col justify-center"
                  style={{ opacity: idx === 0 ? 1 : 0 }}
                >
                  <p className="text-xs font-semibold text-[#FF453A]">
                    {item.activeCount > 0
                      ? `${item.activeCount} active ${item.activeCount === 1 ? "campaign" : "campaigns"}`
                      : `Category 0${idx + 1}`}
                  </p>
                  <h3 className="mt-2.5 text-4xl font-semibold tracking-tight text-[#F5F5F7]">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-base leading-relaxed text-[#C7C7CC]">
                    {item.description}
                  </p>
                  <ul className="mt-6 space-y-2.5">
                    {item.specs.map((spec) => (
                      <li key={spec} className="flex items-center gap-2.5 text-sm text-[#E5E5EA]">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-[#FF453A]">
                          <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                        </span>
                        <span>{spec}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-8 flex items-center gap-3">
                    <Link
                      href={`/fighters?equipment=${encodeURIComponent(item.slug)}`}
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97]"
                    >
                      Browse {item.tabLabel.toLowerCase()}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/fighters?equipment=protective-equipment"
                      className="liquid-glass-overlay inline-flex h-11 items-center rounded-full px-5 text-xs font-medium text-[#F5F5F7] hover:bg-white/[0.12]"
                    >
                      Protective gear
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Dimensional Masked Studio Stage */}
            <div className="lg:col-span-7">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[32px] bg-[#101012] shadow-[0_32px_90px_rgba(0,0,0,0.65)]">
                {items.map((item, idx) => (
                  <div
                    key={item.slug}
                    className="equip-mask-frame absolute inset-0 overflow-hidden bg-[#F5F3EE]"
                    style={{
                      clipPath:
                        idx === 0
                          ? "inset(0% 0% 0% 0% round 28px)"
                          : "inset(100% 0% 0% 0% round 28px)",
                    }}
                  >
                    <Image
                      src={item.image}
                      alt={item.title}
                      fill
                      loading="eager"
                      sizes="56vw"
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-right text-[11px] text-[#8E8E93]">
                Illustrative studio photography. Exact gear models are matched per verified athlete.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Interactive GSAP Flip Showcase */}
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:hidden">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-medium text-[#FF453A]">Direct gear sponsorship</p>
          <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
            Built for the ring.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC]">
            Every contribution goes toward specific boxing equipment — purchased from vetted vendors
            and delivered directly to athletes with zero commission.
          </p>
        </div>
        <EquipmentShowcase items={items} />
      </div>
    </section>
  );
}
