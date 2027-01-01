"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

/**
 * Razor-thin scroll progress hairline driven directly by GSAP ScrollTrigger
 * on the same ticker synchronized with Lenis (zero duplicate RAF loops).
 */
export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      registerGsapPlugins();
      const el = barRef.current;
      if (!el || prefersReducedMotion()) return;

      gsap.set(el, { scaleX: 0, transformOrigin: "left center" });
      gsap.to(el, {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: document.documentElement,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.15,
        },
      });
    },
    { scope: barRef },
  );

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] origin-left bg-[#FF453A]/90"
      style={{ transform: "scaleX(0)" }}
    />
  );
}
