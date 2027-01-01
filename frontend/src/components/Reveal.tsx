"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * GSAP ScrollTrigger section reveal.
 * Content remains 100% visible by default in SSR HTML if JS fails or reduced motion is enabled.
 */
export function Reveal({ children, className = "", delayMs = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      registerGsapPlugins();
      const el = ref.current;
      if (!el || prefersReducedMotion()) return;

      gsap.from(el, {
        y: 20,
        opacity: 0,
        duration: 0.58,
        delay: delayMs / 1000,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: el,
          start: "top 94%",
          once: true,
        },
      });
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
