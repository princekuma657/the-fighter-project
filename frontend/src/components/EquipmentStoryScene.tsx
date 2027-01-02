"use client";

import { EquipmentShowcase, type ShowcaseItem } from "@/components/EquipmentShowcase";

/**
 * Clean, user-controlled equipment showcase — click categories directly at your own pace.
 * Zero scroll pinning or forced scrolling.
 */
export function EquipmentStoryScene({ items }: { items: ShowcaseItem[] }) {
  return (
    <section
      aria-label="Equipment sponsorship"
      className="border-t border-white/[0.08] bg-[#080808] py-20 text-[#F5F5F7] sm:py-28"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
            Built for the ring.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
            Pick a category to see what each sponsorship funds. Gear is ordered directly from vetted
            suppliers with zero commission.
          </p>
        </div>

        <EquipmentShowcase items={items} />
      </div>
    </section>
  );
}
