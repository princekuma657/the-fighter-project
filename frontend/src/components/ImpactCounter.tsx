"use client";

import { useEffect, useRef } from "react";
import { animate } from "animejs";
import { prefersReducedMotion } from "@/lib/motion";

interface ImpactCounterProps {
  /** Real backend-derived integer value, or null when offline */
  value: number | null;
  /** True when formatting as Indian Rupees from paise */
  isPaiseInr?: boolean;
}

/**
 * Selective Anime.js micro-interaction:
 * Animates ONLY verified backend-provided numbers once on viewport entry.
 * Renders an honest static em-dash ("—") whenever backend data is unavailable.
 */
export function ImpactCounter({ value, isPaiseInr = false }: ImpactCounterProps) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el || value === null) return;

    const format = (raw: number) => {
      const rounded = Math.round(raw);
      if (isPaiseInr) {
        return `₹${Math.round(rounded / 100).toLocaleString("en-IN")}`;
      }
      return rounded.toLocaleString("en-IN");
    };

    if (value === 0 || prefersReducedMotion()) {
      el.textContent = format(value);
      return;
    }

    let anim: ReturnType<typeof animate> | null = null;
    const state = { n: 0 };
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        anim = animate(state, {
          n: value,
          duration: 1100,
          ease: "outExpo",
          onUpdate: () => {
            el.textContent = format(state.n);
          },
          onComplete: () => {
            el.textContent = format(value);
          },
        });
      },
      { threshold: 0.25 },
    );
    io.observe(el);

    return () => {
      io.disconnect();
      anim?.pause();
    };
  }, [value, isPaiseInr]);

  if (value === null) {
    return <span className="font-light text-[#8E8E93]">—</span>;
  }

  const initialLabel = isPaiseInr
    ? `₹${Math.round(value / 100).toLocaleString("en-IN")}`
    : value.toLocaleString("en-IN");

  return <span ref={spanRef}>{initialLabel}</span>;
}
