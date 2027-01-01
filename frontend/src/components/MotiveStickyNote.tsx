"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { StickyNote, X } from "lucide-react";

const HIDDEN_PREFIXES = [
  "/donate",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/track",
  "/donor",
  "/admin",
];

/**
 * Non-intrusive matte green sticky-note tucked cleanly onto the right viewport edge.
 * - Starts neatly tucked as a slim side bookmark tab so it NEVER covers hero CTAs,
 *   footer disclaimers, or scroll progress bars on desktop or mobile.
 * - Strictly hidden on checkout, auth, private tracking, donor, and admin routes.
 */
export function MotiveStickyNote() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const hidden = HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (hidden) return null;

  return (
    <aside
      aria-label="Our motive note"
      className="pointer-events-none fixed right-0 top-1/2 z-40 flex -translate-y-1/2 items-center"
    >
      {open ? (
        <div className="pointer-events-auto relative mr-3 w-[228px] origin-right rounded-[18px] border border-[#22543D]/25 bg-[#D7F0DC]/96 p-4 text-[#112619] shadow-[0_18px_44px_rgba(0,0,0,0.52)] backdrop-blur-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:mr-4 sm:rotate-[-1.25deg] sm:hover:rotate-0">
          <span
            aria-hidden="true"
            className="absolute -top-1.5 left-1/2 h-3 w-11 -translate-x-1/2 rounded-full bg-[#B7E1BF]/90 shadow-sm"
          />

          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#1E5631]">
              <StickyNote className="h-3 w-3" aria-hidden="true" />
              Our Motive
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close motive note"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#1E5631]/80 transition-colors hover:bg-[#1E5631]/10 hover:text-[#112619]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-2 text-[12px] font-medium leading-[1.45] text-[#132A1C]">
            Talent should never lose because of equipment costs.
          </p>
          <p className="mt-1.5 text-[11px] leading-[1.42] text-[#244732]">
            0% commission. Real gear bought directly for verified fighters — never cash transfers.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-label="Open Our Motive note"
          className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 border-[#22543D]/25 bg-[#D7F0DC]/95 px-2 py-3 text-[#112619] shadow-[0_10px_28px_rgba(0,0,0,0.42)] backdrop-blur-md transition-all duration-200 hover:-translate-x-0.5 hover:bg-[#E4F7E8] active:scale-[0.97]"
        >
          <StickyNote className="h-3.5 w-3.5 text-[#1E5631]" aria-hidden="true" />
          <span
            className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#132A1C]"
            style={{ writingMode: "vertical-rl" }}
          >
            Motive
          </span>
        </button>
      )}
    </aside>
  );
}
