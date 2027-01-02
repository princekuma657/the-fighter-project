"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const PILLARS = [
  {
    num: "01",
    title: "Talent deserves opportunity",
    body: "Across India, committed fighters step onto the canvas every morning regardless of income.",
  },
  {
    num: "02",
    title: "The right equipment",
    body: "Fitted gloves, ankle-supporting shoes, clean wraps, and safe headgear turn daily grit into readiness.",
  },
  {
    num: "03",
    title: "Direct support, zero commission",
    body: "Every rupee backs a specific equipment need in INR — never sent as cash transfers.",
  },
  {
    num: "04",
    title: "Verified delivery proof",
    body: "Every athlete is reviewed first, every order has dual-control approval, and receipts are tracked openly.",
  },
];

/**
 * Clean wide-frame photographic editorial section — natural scrolling, zero pinning or scroll-jacking.
 */
export function InsideRingScene() {
  return (
    <section
      id="inside-the-ring"
      aria-label="Inside the Ring"
      className="bg-[#080808] py-20 text-[#F5F5F7] sm:py-28"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
              From training floor to the ring.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
              We buy real boxing gear straight from vetted vendors and deliver it to verified gyms.
              No middlemen, no cash payouts.
            </p>
          </div>
          <Link
            href="/how-it-works"
            className="editorial-link shrink-0 text-sm font-medium text-[#F5F5F7]"
          >
            How it works <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="relative mt-10 aspect-[16/9] w-full overflow-hidden rounded-[24px] bg-[#101012] sm:rounded-[32px]">
          <Image
            src="/images/ring-entrance.webp"
            alt="Symmetrical view stepping up steel stairs into an empty championship boxing ring under a warm overhead spotlight"
            fill
            sizes="(max-width: 1280px) 100vw, 1240px"
            className="object-cover object-center"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808]/65 via-transparent to-transparent"
            aria-hidden="true"
          />
          <span className="absolute bottom-4 left-5 text-[11px] text-[#E5E5EA]/80">
            Illustrative documentary photography
          </span>
        </div>

        <div className="mt-12 grid gap-8 border-t border-white/[0.10] pt-10 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((item) => (
            <div key={item.num}>
              <span className="text-xs font-semibold tabular-nums text-[#FF453A]">{item.num}</span>
              <h3 className="mt-2 text-lg font-semibold tracking-tight text-[#F5F5F7]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#AEAEB2]">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
