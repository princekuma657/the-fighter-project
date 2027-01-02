"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Megaphone, Pin, StickyNote, X } from "lucide-react";
import { formatDateIn } from "@/lib/format";
import type { AnnouncementItem } from "@/lib/types";

const HIDDEN_PREFIXES = [
  "/support",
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
 * - Shows the latest admin-published announcement when one is live, linking to /announcements.
 * - Falls back to the core zero-commission motive note when no announcement is published yet.
 * - Strictly hidden on checkout, auth, private tracking, donor, and admin routes.
 */
export function MotiveStickyNote({
  latestAnnouncement = null,
  announcementCount = 0,
}: {
  latestAnnouncement?: AnnouncementItem | null;
  announcementCount?: number;
}) {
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

  const hasAnnouncement = Boolean(latestAnnouncement);

  return (
    <aside
      aria-label={hasAnnouncement ? "Latest announcement note" : "Our motive note"}
      className="pointer-events-none fixed right-0 top-1/2 z-40 flex -translate-y-1/2 items-center"
    >
      {open ? (
        <div className="pointer-events-auto relative mr-3 w-[256px] origin-right rounded-[18px] border border-[#22543D]/25 bg-[#D7F0DC]/96 p-4 text-[#112619] shadow-[0_18px_44px_rgba(0,0,0,0.52)] backdrop-blur-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:mr-4 sm:rotate-[-1deg] sm:hover:rotate-0">
          <span
            aria-hidden="true"
            className="absolute -top-1.5 left-1/2 h-3 w-11 -translate-x-1/2 rounded-full bg-[#B7E1BF]/90 shadow-sm"
          />

          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#1E5631]">
              {hasAnnouncement ? (
                <>
                  {latestAnnouncement!.is_pinned ? (
                    <Pin className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Megaphone className="h-3 w-3" aria-hidden="true" />
                  )}
                  {latestAnnouncement!.category}
                </>
              ) : (
                <>
                  <StickyNote className="h-3 w-3" aria-hidden="true" />
                  Our Motive
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close note"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#1E5631]/80 transition-colors hover:bg-[#1E5631]/10 hover:text-[#112619]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {hasAnnouncement && latestAnnouncement ? (
            <>
              <p className="mt-2 text-[13px] font-bold leading-[1.35] text-[#112619]">
                {latestAnnouncement.title}
              </p>
              <p className="mt-1.5 line-clamp-4 text-[11px] leading-[1.45] text-[#244732]">
                {latestAnnouncement.body}
              </p>
              <div className="mt-2.5 flex items-center justify-between border-t border-[#1E5631]/15 pt-2.5">
                <span className="text-[10px] font-medium text-[#2A583C]">
                  {formatDateIn(latestAnnouncement.published_at)}
                </span>
                <Link
                  href="/announcements"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#112619] hover:text-[#1E5631]"
                >
                  {announcementCount > 1 ? `All ${announcementCount} updates` : "Announcements"}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-[12px] font-medium leading-[1.45] text-[#132A1C]">
                Talent should never lose because of equipment costs.
              </p>
              <p className="mt-1.5 text-[11px] leading-[1.42] text-[#244732]">
                0% commission. Real gear bought directly for verified fighters — never cash transfers.
              </p>
              <div className="mt-2.5 border-t border-[#1E5631]/15 pt-2.5">
                <Link
                  href="/announcements"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#112619] hover:text-[#1E5631]"
                >
                  Announcements board
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-label={hasAnnouncement ? "Open latest announcement note" : "Open Our Motive note"}
          className="pointer-events-auto relative flex flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 border-[#22543D]/25 bg-[#D7F0DC]/95 px-2 py-3 text-[#112619] shadow-[0_10px_28px_rgba(0,0,0,0.42)] backdrop-blur-md transition-all duration-200 hover:-translate-x-0.5 hover:bg-[#E4F7E8] active:scale-[0.97]"
        >
          {hasAnnouncement && (
            <span
              aria-hidden="true"
              className="absolute -left-1 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-[#D7F0DC] bg-[#C8102E]"
            />
          )}
          {hasAnnouncement ? (
            <Megaphone className="h-3.5 w-3.5 text-[#1E5631]" aria-hidden="true" />
          ) : (
            <StickyNote className="h-3.5 w-3.5 text-[#1E5631]" aria-hidden="true" />
          )}
          <span
            className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#132A1C]"
            style={{ writingMode: "vertical-rl" }}
          >
            {hasAnnouncement ? "Updates" : "Motive"}
          </span>
        </button>
      )}
    </aside>
  );
}
