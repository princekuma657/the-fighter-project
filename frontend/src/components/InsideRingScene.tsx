"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { gsap, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

const STAGES = [
  {
    num: "01",
    eyebrow: "Inside the ring",
    title: "Talent deserves opportunity.",
    body: "Before dawn across India, committed fighters lace up and step onto the canvas — driven by discipline regardless of income.",
    image: "/images/ring-entrance.webp",
    alt: "Symmetrical view stepping up steel stairs into an empty championship boxing ring under a warm overhead spotlight",
  },
  {
    num: "02",
    eyebrow: "Preparation",
    title: "Fighters need the right equipment.",
    body: "Fresh wraps, fitted gloves, ankle-supporting shoes, and safe headgear turn daily grit into tournament readiness.",
    image: "/images/story-handwraps.webp",
    alt: "Close-up of a fighter wrapping crimson cotton hand wraps in morning sunlight",
  },
  {
    num: "03",
    eyebrow: "Discipline",
    title: "Community support makes participation possible.",
    body: "Supporters fund specific equipment directly in INR — zero platform commission, never sent as cash transfers.",
    image: "/images/story-heavybag.webp",
    alt: "Monochrome documentary photograph of a weathered leather punching bag on steel chains",
  },
  {
    num: "04",
    eyebrow: "Real impact",
    title: "Every verified contribution creates real impact.",
    body: "Every athlete is verified first, every order requires dual-control approval, and redacted delivery proof closes the loop.",
    image: "/images/hero-ring.jpg",
    alt: "Boxing ring illuminated by morning light inside a training hall",
  },
];

/**
 * SCENE B — Inside the Ring (Full-Bleed Pinned Zoom-Crop Cinema)
 *   - Frame expands from a cropped rounded portal (`inset(14% 10% 14% 10% round 40px)`)
 *     to full edge-to-edge 100vw cinema (`inset(0% 0% 0% 0% round 0px)`) as you scroll in.
 *   - Image cross-dissolves smoothly through 4 documentary chapters with continuous scale.
 *   - Timed stage typography glides up & out cleanly in reverse too.
 *   - Mobile & reduced-motion: crisp unpinned vertical editorial sequence.
 */
export function InsideRingScene() {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [activeStage, setActiveStage] = useState(0);

  useGSAP(
    () => {
      registerGsapPlugins();
      const section = sectionRef.current;
      const frame = frameRef.current;
      if (!section || !frame || prefersReducedMotion()) return;

      const mm = gsap.matchMedia();

      mm.add("(min-width: 1024px)", () => {
        const layers = gsap.utils.toArray<HTMLElement>(".ring-cinema-layer", section);
        const texts = gsap.utils.toArray<HTMLElement>(".ring-cinema-text", section);
        const firstLayer = layers[0];
        const firstText = texts[0];
        if (!firstLayer || !firstText) return;

        // Initial cropped portal state before opening into full-bleed cinema
        gsap.set(frame, { clipPath: "inset(14% 10% 14% 10% round 40px)" });
        gsap.set(layers, { opacity: 0, scale: 1.16 });
        gsap.set(firstLayer, { opacity: 1, scale: 1.14 });
        gsap.set(texts, { opacity: 0, y: 42 });
        gsap.set(firstText, { opacity: 1, y: 0 });
        if (progressBarRef.current) {
          gsap.set(progressBarRef.current, { scaleX: 0, transformOrigin: "left center" });
        }

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "+=235%",
            pin: true,
            scrub: 0.65,
            anticipatePin: 1,
            onUpdate: (self) => {
              // Match timeline crossfade breakpoints so bottom pill stays synced with visible headline
              const p = self.progress;
              const idx = p < 0.34 ? 0 : p < 0.59 ? 1 : p < 0.84 ? 2 : 3;
              setActiveStage(idx);
            },
          },
        });

        // Opening zoom-crop portal expansion: pulling the viewer physically inside the ring
        tl.to(frame, { clipPath: "inset(0% 0% 0% 0% round 0px)", duration: 0.85, ease: "power2.inOut" }, 0)
          .to(firstLayer, { scale: 1.0, duration: 1.05, ease: "power2.out" }, 0);

        if (progressBarRef.current) {
          tl.to(progressBarRef.current, { scaleX: 1, ease: "none", duration: 3.6 }, 0);
        }

        // Cross-dissolve & stage choreography across remaining chapters
        for (let i = 0; i < STAGES.length - 1; i++) {
          const at = 0.95 + i * 0.92;
          const curLayer = layers[i];
          const nextLayer = layers[i + 1];
          const curText = texts[i];
          const nextText = texts[i + 1];
          if (!curLayer || !nextLayer || !curText || !nextText) continue;

          tl.to(curText, { opacity: 0, y: -38, duration: 0.38, ease: "power2.in" }, at)
            .fromTo(
              nextText,
              { opacity: 0, y: 42 },
              { opacity: 1, y: 0, duration: 0.42, ease: "power3.out" },
              at + 0.22,
            )
            .to(curLayer, { opacity: 0, scale: 1.08, duration: 0.55, ease: "power2.inOut" }, at)
            .fromTo(
              nextLayer,
              { opacity: 0, scale: 1.15 },
              { opacity: 1, scale: 1.02, duration: 0.65, ease: "power2.out" },
              at,
            );
        }

        // Soft closing scale-back leading naturally into Scene C
        const lastLayer = layers[layers.length - 1];
        if (lastLayer) {
          tl.to(lastLayer, { scale: 0.98, duration: 0.35, ease: "power1.out" }, 3.55);
        }
      });

      return () => mm.revert();
    },
    { scope: sectionRef },
  );

  return (
    <section
      id="inside-the-ring"
      ref={sectionRef}
      aria-label="Inside the Ring"
      className="relative bg-[#080808] text-[#F5F5F7]"
    >
      {/* Desktop Full-Bleed Pinned Zoom-Crop Cinema */}
      <div className="relative hidden h-[100svh] w-full overflow-hidden lg:block">
        <div
          ref={frameRef}
          className="relative h-full w-full overflow-hidden bg-[#101012]"
          style={{ clipPath: "inset(0% 0% 0% 0% round 0px)" }}
        >
          {STAGES.map((st, idx) => (
            <div
              key={st.num}
              className="ring-cinema-layer absolute inset-0"
              style={{ opacity: idx === 0 ? 1 : 0 }}
            >
              <Image
                src={st.image}
                alt={st.alt}
                fill
                loading="eager"
                sizes="100vw"
                className="object-cover object-center"
              />
            </div>
          ))}

          {/* Atmospheric dark scrim for razor-sharp typography */}
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808]/92 via-[#080808]/40 to-[#080808]/35"
            aria-hidden="true"
          />

          {/* Stage Typography */}
          <div className="pointer-events-none absolute inset-0 mx-auto flex max-w-[1280px] flex-col justify-end px-8 pb-20">
            <div className="relative min-h-[210px] max-w-2xl">
              {STAGES.map((st, idx) => (
                <article
                  key={st.num}
                  aria-hidden={idx !== activeStage}
                  className="ring-cinema-text absolute inset-x-0 bottom-0"
                  style={{ opacity: idx === 0 ? 1 : 0 }}
                >
                  <p className="text-xs font-semibold tracking-[0.06em] text-[#FF453A] uppercase">
                    {st.num} · {st.eyebrow}
                  </p>
                  <h2 className="mt-3 text-5xl font-semibold leading-[1.02] tracking-tight text-[#F5F5F7] xl:text-6xl">
                    {st.title}
                  </h2>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-[#E5E5EA] xl:text-lg">
                    {st.body}
                  </p>
                  {idx === STAGES.length - 1 && (
                    <Link
                      href="/fighters"
                      className="pointer-events-auto mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808] transition-all hover:bg-white"
                    >
                      Meet verified fighters
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </article>
              ))}
            </div>

            {/* Bottom Progress Scrubber Bar */}
            <div className="mt-10 flex items-center justify-between gap-6">
              <div className="flex items-center gap-2">
                {STAGES.map((st, idx) => (
                  <span
                    key={st.num}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums transition-colors duration-300 ${
                      idx === activeStage
                        ? "bg-[#F5F5F7] text-[#080808]"
                        : "border border-white/20 bg-black/35 text-[#C7C7CC]"
                    }`}
                  >
                    {st.num}
                  </span>
                ))}
              </div>
              <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/20">
                <div ref={progressBarRef} className="h-full w-full bg-[#FF453A]" />
              </div>
              <span className="shrink-0 text-[11px] text-[#C7C7CC]">Illustrative documentary artwork</span>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Naturally Scrolling Editorial Stack (No Pinning) */}
      <div className="mx-auto max-w-[1280px] space-y-6 px-5 py-20 sm:px-8 lg:hidden">
        <div>
          <p className="text-xs font-medium text-[#FF453A]">Inside the ring</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-4xl">
            From training floor to the ring.
          </h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {STAGES.map((st) => (
            <article key={st.num} className="liquid-glass overflow-hidden rounded-[28px] p-3">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[20px]">
                <Image
                  src={st.image}
                  alt={st.alt}
                  fill
                  sizes="(max-width: 640px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
              <div className="px-2 pb-3 pt-4">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <span className="tabular-nums text-[#FF453A]">{st.num}</span>
                  <span className="text-[#C7C7CC]">{st.eyebrow}</span>
                </div>
                <h3 className="mt-1.5 text-lg font-semibold leading-snug text-[#F5F5F7]">
                  {st.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#C7C7CC] sm:text-sm">{st.body}</p>
              </div>
            </article>
          ))}
        </div>

        <p className="text-xs text-[#8E8E93]">
          Illustrative documentary artwork — real athlete stories appear only with verified written consent.
        </p>
      </div>
    </section>
  );
}
