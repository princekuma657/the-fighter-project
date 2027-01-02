"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import { useSmoothScroll } from "@/components/SmoothScrollProvider";
import { isRealPublicEmail } from "@/lib/format";
import { gsap, SplitText, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";
import type { PublicConfig } from "@/lib/types";

/**
 * Three-level signature footer on continuous #080808 canvas:
 *   Level 1: Atmospheric Liquid Glass campaign CTA ("Be in their corner.")
 *   Level 2: Clean spacious Inter navigation groups
 *   Level 3: Scroll-revealed signature wordmark "THE FIGHTER PROJECT." + tagline + glass back-to-top
 */
export function Footer({ config }: { config: PublicConfig }) {
  const realEmail = isRealPublicEmail(config.support_email);
  const { scrollTo } = useSmoothScroll();
  const footerRef = useRef<HTMLElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      registerGsapPlugins();
      const wordmark = wordmarkRef.current;
      if (!wordmark || prefersReducedMotion()) return;

      const split = SplitText.create(wordmark, {
        type: "words",
        wordsClass: "inline-block",
      });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: wordmark,
          start: "top 98%",
          end: "bottom 78%",
          scrub: 0.55,
        },
      });

      tl.from(wordmark, { scale: 0.94, opacity: 0.35, ease: "none" }, 0).from(
        split.words,
        {
          yPercent: 45,
          xPercent: (i: number) => (i - 1) * 14,
          opacity: 0.2,
          stagger: 0.08,
          ease: "power2.out",
        },
        0,
      );

      return () => split.revert();
    },
    { scope: footerRef },
  );

  return (
    <footer ref={footerRef} className="relative overflow-hidden bg-[#080808] pt-16 text-[#F5F5F7] sm:pt-24">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden opacity-20" aria-hidden="true">
        <Image
          src="/images/hero-ring.jpg"
          alt=""
          fill
          sizes="100vw"
          className="atmospheric-photo-mask object-cover grayscale"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8">
        {/* LEVEL 1 — Translucent Liquid Glass Campaign CTA */}
        <div className="liquid-glass rounded-[32px] p-7 sm:p-12 lg:flex lg:items-center lg:justify-between lg:p-14">
          <div className="max-w-xl">
            <h2 className="text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
              Be in their corner.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
              Help the next generation of fighters step into the ring. Every contribution sponsors
              specific boxing equipment — never transferred as cash.
            </p>
          </div>
          <div className="mt-6 lg:mt-0 lg:shrink-0">
            <Link
              href="/fighters"
              className="group inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#F5F5F7] px-8 text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97] sm:w-auto"
            >
              Support a Fighter
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>

        {/* LEVEL 2 — Clean Spacious Navigation */}
        <div className="mt-16 grid grid-cols-2 gap-x-8 gap-y-10 border-t border-white/[0.08] pt-14 sm:grid-cols-3">
          <div>
            <h3 className="text-xs font-medium text-[#8E8E93]">Explore</h3>
            <ul className="mt-5 space-y-3 text-sm text-[#C7C7CC]">
              <li><Link href="/fighters" className="editorial-link hover:text-[#F5F5F7]">Fighters</Link></li>
              <li><Link href="/impact" className="editorial-link hover:text-[#F5F5F7]">Our Impact</Link></li>
              <li><Link href="/how-it-works" className="editorial-link hover:text-[#F5F5F7]">How It Works</Link></li>
              <li><Link href="/stories" className="editorial-link hover:text-[#F5F5F7]">Fighter Stories</Link></li>
              <li><Link href="/announcements" className="editorial-link hover:text-[#F5F5F7]">Announcements</Link></li>
              <li><Link href="/about" className="editorial-link hover:text-[#F5F5F7]">About</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-medium text-[#8E8E93]">Support</h3>
            <ul className="mt-5 space-y-3 text-sm text-[#C7C7CC]">
              <li><Link href="/donate" className="editorial-link hover:text-[#F5F5F7]">Support</Link></li>
              <li><Link href="/track" className="editorial-link hover:text-[#F5F5F7]">Track Support</Link></li>
              <li><Link href="/donor" className="editorial-link hover:text-[#F5F5F7]">Supporter Account</Link></li>
              <li>
                {realEmail ? (
                  <a href={`mailto:${config.support_email}`} className="editorial-link hover:text-[#F5F5F7]">
                    {config.support_email}
                  </a>
                ) : (
                  <span className="text-[#8E8E93]">Contact address coming soon</span>
                )}
              </li>
            </ul>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <h3 className="text-xs font-medium text-[#8E8E93]">Trust &amp; Safety</h3>
            <ul className="mt-5 grid grid-cols-2 gap-3 text-sm text-[#C7C7CC] sm:grid-cols-1">
              <li><Link href="/transparency" className="editorial-link hover:text-[#F5F5F7]">Transparency</Link></li>
              <li><Link href="/policies/donation-policy" className="editorial-link hover:text-[#F5F5F7]">Support Policy</Link></li>
              <li><Link href="/policies/refund-policy" className="editorial-link hover:text-[#F5F5F7]">Refund Policy</Link></li>
              <li><Link href="/policies/privacy-policy" className="editorial-link hover:text-[#F5F5F7]">Privacy Policy</Link></li>
              <li><Link href="/policies/terms-of-use" className="editorial-link hover:text-[#F5F5F7]">Terms of Use</Link></li>
              <li><Link href="/policies/safeguarding-policy" className="editorial-link hover:text-[#F5F5F7]">Safeguarding</Link></li>
              <li><Link href="/policies/advertisement-disclosure" className="editorial-link hover:text-[#F5F5F7]">Advertising Disclosure</Link></li>
            </ul>
          </div>
        </div>

        {/* LEVEL 3 — Signature Wordmark + Tagline + Glass Back-to-Top */}
        <div className="mt-16 overflow-hidden border-t border-white/[0.08] pt-10">
          <div className="overflow-hidden">
            <div
              ref={wordmarkRef}
              className="font-poster w-full select-none text-center text-[clamp(2rem,9.1vw,8.4rem)] uppercase leading-[0.9] tracking-[-0.025em] text-[#F5F5F7]"
            >
              THE FIGHTER PROJECT.
            </div>
          </div>

          <div className="mt-8 flex flex-col items-start justify-between gap-6 pb-10 sm:flex-row sm:items-center">
            <div className="space-y-1.5 text-xs leading-relaxed text-[#8E8E93]">
              <p className="text-sm font-medium text-[#C7C7CC]">
                Built for fighters. Powered by people.
              </p>
              <p>
                {config.legal_registration_number
                  ? `Legal entity: ${config.legal_entity_name} · Registration: ${config.legal_registration_number}.`
                  : "Formal nonprofit registration details are pending verification and will be published once confirmed."}{" "}
                {config.live_payments_enabled
                  ? "Domestic INR support enabled."
                  : "Sandbox mode is active; live support remains disabled until onboarding is finished."}
              </p>
              <p>
                Campaign photography is illustrative editorial artwork and does not depict verified
                verified athletes. © {new Date().getFullYear()} The Fighter Project.
              </p>
            </div>

            <button
              type="button"
              aria-label="Back to top"
              onClick={() => scrollTo(0)}
              className="liquid-glass-overlay inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#F5F5F7] transition-all hover:bg-[#F5F5F7] hover:text-[#080808] active:scale-[0.94]"
            >
              <ArrowUp className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
