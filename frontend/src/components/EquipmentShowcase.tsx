"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Flip, gsap, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

export interface ShowcaseItem {
  slug: string;
  tabLabel: string;
  title: string;
  description: string;
  specs: string[];
  image: string;
  activeCount: number;
}

/**
 * Apple-style Equipment Showcase powered by GSAP Flip + masked transitions.
 * Keeps all studio product frames eagerly mounted for instant 0ms crossfade.
 */
export function EquipmentShowcase({ items }: { items: ShowcaseItem[] }) {
  const [selectedSlug, setSelectedSlug] = useState(items[0]?.slug ?? "gloves");
  const containerRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);

  const current = items.find((i) => i.slug === selectedSlug) ?? items[0];

  const handleSelect = (slug: string) => {
    if (slug === selectedSlug) return;
    registerGsapPlugins();
    if (pillRef.current && !prefersReducedMotion()) {
      flipStateRef.current = Flip.getState(pillRef.current);
    }
    setSelectedSlug(slug);
  };

  useGSAP(
    () => {
      registerGsapPlugins();
      if (prefersReducedMotion()) {
        flipStateRef.current = null;
        return;
      }

      if (flipStateRef.current) {
        Flip.from(flipStateRef.current, {
          duration: 0.42,
          ease: "power3.out",
          absolute: true,
        });
        flipStateRef.current = null;
      }

      if (copyRef.current) {
        gsap.fromTo(
          copyRef.current,
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.34, ease: "power3.out", clearProps: "transform" },
        );
      }
    },
    { scope: containerRef, dependencies: [selectedSlug] },
  );

  if (!current) return null;

  return (
    <div ref={containerRef} className="mt-10">
      {/* iOS Liquid Glass Segmented Control with GSAP Flip Pill */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Equipment categories"
          className="liquid-glass-pill inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1.5"
        >
          {items.map((item) => {
            const active = item.slug === current.slug;
            return (
              <button
                key={item.slug}
                type="button"
                role="tab"
                id={`equip-tab-${item.slug}`}
                aria-selected={active}
                aria-controls={`equip-panel-${item.slug}`}
                onClick={() => handleSelect(item.slug)}
                className={`relative shrink-0 rounded-full px-4 py-2 text-xs font-medium transition-colors sm:px-5 sm:text-sm ${
                  active ? "text-[#080808]" : "text-[#C7C7CC] hover:text-[#F5F5F7]"
                }`}
              >
                {active && (
                  <span
                    ref={pillRef}
                    data-flip-id="equip-active-pill"
                    className="absolute inset-0 rounded-full bg-[#F5F5F7] shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 whitespace-nowrap">{item.tabLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Spotlight Panel */}
      <div
        role="tabpanel"
        id={`equip-panel-${current.slug}`}
        aria-labelledby={`equip-tab-${current.slug}`}
        className="liquid-glass mt-7 overflow-hidden rounded-[32px] p-4 sm:p-6 lg:p-7"
      >
        <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-10">
          {/* Eagerly mounted studio frames for 0ms crossfade + subtle scale */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[24px] bg-[#F5F3EE] lg:col-span-7">
            {items.map((imgItem) => {
              const isCurrent = imgItem.slug === current.slug;
              return (
                <Image
                  key={imgItem.slug}
                  src={imgItem.image}
                  alt={isCurrent ? imgItem.title : ""}
                  aria-hidden={!isCurrent}
                  fill
                  loading="eager"
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className={`object-cover transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isCurrent ? "scale-100 opacity-100" : "pointer-events-none scale-[1.04] opacity-0"
                  }`}
                />
              );
            })}
          </div>

          <div ref={copyRef} className="min-w-0 px-2 pb-2 lg:col-span-5 lg:px-0 lg:pr-3">
            <p className="text-xs font-medium text-[#FF453A]">
              {current.activeCount > 0
                ? `${current.activeCount} active ${current.activeCount === 1 ? "campaign" : "campaigns"}`
                : "Category overview"}
            </p>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-[#F5F5F7] sm:text-4xl">
              {current.title}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
              {current.description}
            </p>

            <ul className="mt-6 space-y-2.5">
              {current.specs.map((spec) => (
                <li key={spec} className="flex items-center gap-2.5 text-xs text-[#E5E5EA] sm:text-sm">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-[#FF453A]">
                    <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  <span>{spec}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href={`/fighters?equipment=${encodeURIComponent(current.slug)}`}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97]"
              >
                Browse {current.tabLabel.toLowerCase()}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/fighters?equipment=protective-equipment"
                className="liquid-glass-overlay inline-flex h-11 items-center justify-center rounded-full px-5 text-xs font-medium text-[#F5F5F7] hover:bg-white/[0.12]"
              >
                Protective gear
              </Link>
            </div>
            <p className="mt-4 text-[11px] text-[#8E8E93]">
              Illustrative studio photography. Exact gear models are matched to each verified athlete.
            </p>
          </div>
        </div>
      </div>

      {/* Quick-Switch Strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => {
          const active = item.slug === current.slug;
          return (
            <button
              key={item.slug}
              type="button"
              onClick={() => handleSelect(item.slug)}
              className={`liquid-glass group flex items-center gap-3 rounded-[20px] p-2.5 text-left transition-all ${
                active ? "border-white/[0.28] bg-white/[0.09]" : "opacity-75 hover:opacity-100"
              }`}
            >
              <div className="relative h-11 w-14 shrink-0 overflow-hidden rounded-[12px] bg-[#F5F3EE]">
                <Image
                  src={item.image}
                  alt=""
                  fill
                  sizes="80px"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#F5F5F7]">{item.tabLabel}</div>
                <div className="truncate text-[11px] text-[#8E8E93]">
                  {item.activeCount > 0 ? `${item.activeCount} live` : "View specs"}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
