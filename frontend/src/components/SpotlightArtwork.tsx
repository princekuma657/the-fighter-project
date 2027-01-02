"use client";

import { useCallback, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * Interactive spotlight reveal photograph (pure CSS mask + rAF custom properties,
 * zero WebGL, zero custom cursor replacement, zero per-pixel React re-renders).
 *
 * - Default & touch/reduced-motion state: moody wide frame with a focused warm beam over the gloves.
 * - Desktop hover: pointer moves a feathered radial spotlight mask that blooms full-color
 *   oxblood leather detail with subtle ±8px photographic depth drift.
 */
export function SpotlightArtwork() {
  const frameRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const scheduleRef = useRef<() => void>(() => {});
  const targetRef = useRef({ x: 58, y: 62, hover: 0 });
  const currentRef = useRef({ x: 58, y: 62, hover: 0 });

  useEffect(() => {
    const step = () => {
      const el = frameRef.current;
      if (!el) {
        rafRef.current = null;
        return;
      }
      const cur = currentRef.current;
      const tgt = targetRef.current;
      cur.x += (tgt.x - cur.x) * 0.14;
      cur.y += (tgt.y - cur.y) * 0.14;
      cur.hover += (tgt.hover - cur.hover) * 0.12;

      const shiftX = ((cur.x - 50) / 50) * -14 * cur.hover;
      const shiftY = ((cur.y - 50) / 50) * -10 * cur.hover;
      const radius = 170 + cur.hover * 230;

      el.style.setProperty("--mx", `${cur.x.toFixed(2)}%`);
      el.style.setProperty("--my", `${cur.y.toFixed(2)}%`);
      el.style.setProperty("--spot-r", `${radius.toFixed(0)}px`);
      el.style.setProperty("--px", `${shiftX.toFixed(2)}px`);
      el.style.setProperty("--py", `${shiftY.toFixed(2)}px`);
      el.style.setProperty("--spot-alpha", `${(0.2 + cur.hover * 0.8).toFixed(3)}`);

      const dist =
        Math.abs(tgt.x - cur.x) + Math.abs(tgt.y - cur.y) + Math.abs(tgt.hover - cur.hover);
      if (dist > 0.08) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    scheduleRef.current = () => {
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(step);
      }
    };

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const scheduleTick = useCallback(() => {
    scheduleRef.current();
  }, []);

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    targetRef.current.x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    targetRef.current.y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    targetRef.current.hover = 1;
    scheduleTick();
  }

  function onPointerLeave() {
    targetRef.current.x = 58;
    targetRef.current.y = 62;
    targetRef.current.hover = 0;
    scheduleTick();
  }

  return (
    <section
      aria-label="Equipment spotlight"
      className="relative scroll-mt-24 overflow-hidden bg-[#080808] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#FF453A]">Interactive spotlight</p>
            <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
              Every stitch matters.
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-[#AEAEB2] sm:text-right">
            Move your cursor across the canvas to reveal full detail — the exact kind of ring-ready
            craftsmanship every fighter deserves.
          </p>
        </div>

        <div
          ref={frameRef}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          style={
            {
              "--mx": "58%",
              "--my": "62%",
              "--spot-r": "170px",
              "--px": "0px",
              "--py": "0px",
              "--spot-alpha": "0.2",
            } as React.CSSProperties
          }
          className="group relative aspect-[16/9] w-full overflow-hidden rounded-[32px] border border-white/[0.10] bg-[#0B0B0B] shadow-[0_30px_90px_rgba(0,0,0,0.65)]"
        >
          {/* Base moody monochrome frame */}
          <div
            className="absolute -inset-4 will-change-transform"
            style={{ transform: "translate3d(var(--px), var(--py), 0) scale(1.04)" }}
          >
            <Image
              src="/images/spotlight-gloves.webp"
              alt="Deep crimson leather lace-up boxing gloves and coiled hand wraps resting on dark weathered canvas under warm studio beam light"
              fill
              sizes="(max-width: 1280px) 100vw, 1240px"
              className="object-cover object-center grayscale brightness-[0.44] contrast-[1.16]"
            />
          </div>

          {/* Cursor-revealed full-color oxblood leather layer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 will-change-transform"
            style={{
              transform: "translate3d(var(--px), var(--py), 0) scale(1.04)",
              maskImage:
                "radial-gradient(var(--spot-r) circle at var(--mx) var(--my), #000 0%, rgba(0,0,0,0.92) 42%, rgba(0,0,0,0.22) 72%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(var(--spot-r) circle at var(--mx) var(--my), #000 0%, rgba(0,0,0,0.92) 42%, rgba(0,0,0,0.22) 72%, transparent 100%)",
            }}
          >
            <Image
              src="/images/spotlight-gloves.webp"
              alt=""
              fill
              sizes="(max-width: 1280px) 100vw, 1240px"
              className="object-cover object-center brightness-[1.16] contrast-[1.12] saturate-[1.35]"
            />
          </div>

          {/* Subtle warm light-beam glaze tracking pointer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              opacity: "var(--spot-alpha)",
              background:
                "radial-gradient(360px circle at var(--mx) var(--my), rgba(255, 226, 200, 0.18), rgba(200, 16, 46, 0.14) 44%, transparent 74%)",
              mixBlendMode: "screen",
            }}
          />

          {/* Soft vignette anchoring bottom caption */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808]/88 via-transparent to-[#080808]/25"
          />

          <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:p-10">
            <div className="max-w-lg">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#FF857D]">
                Equipment-first support
              </p>
              <p className="mt-1.5 text-lg font-medium text-[#F5F5F7] sm:text-2xl">
                Direct gear. Zero cash transfers. Zero commission.
              </p>
            </div>
            <Link
              href="/fighters"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97]"
            >
              Support a Fighter
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
