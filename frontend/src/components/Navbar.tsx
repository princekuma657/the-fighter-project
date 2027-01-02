"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, ChevronDown, User, X } from "lucide-react";
import { useSmoothScroll } from "@/components/SmoothScrollProvider";

interface NavbarProps {
  brandName: string;
}

const PRIMARY_LINKS = [
  { href: "/", label: "Home" },
  { href: "/fighters", label: "Fighters" },
  { href: "/impact", label: "Our Impact" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/about", label: "About" },
];

const MOBILE_PRIMARY_LINKS = [
  { href: "/", label: "Home" },
  { href: "/fighters", label: "Fighters" },
  { href: "/impact", label: "Our Impact" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/stories", label: "Stories" },
  { href: "/transparency", label: "Transparency" },
  { href: "/about", label: "About" },
  { href: "/donor", label: "Account" },
];

const MORE_LINKS = [
  { href: "/announcements", label: "Announcements", desc: "Latest team updates & notices" },
  { href: "/transparency", label: "Transparency", desc: "Public accounts & allocations" },
  { href: "/stories", label: "Fighter Stories", desc: "Documentary dispatches" },
  { href: "/track", label: "Track Support", desc: "Private receipt & delivery status" },
  { href: "/policies/safeguarding-policy", label: "Safeguarding", desc: "Athlete consent & protection" },
  { href: "/policies/support-policy", label: "Support Policy", desc: "Zero-commission terms" },
];

/**
 * Apple Liquid Glass floating navigation bar (CSS spring transitions, zero transformed fixed header).
 *
 * Mobile menu fix notes:
 *   1. `.liquid-glass` moved inside `@layer components` so Tailwind `fixed` & `absolute` are never overridden.
 *   2. Radix Dialog.Portal renders directly under <body>, escaping header stacking contexts.
 *   3. Syncs with Lenis pause()/resume() and always releases scroll lock on close/unmount/navigation.
 *   4. Auto-closes on route changes and restores focus cleanly to the hamburger trigger.
 */
export function Navbar({ brandName }: NavbarProps) {
  const pathname = usePathname();
  const { pause: pauseScroll, resume: resumeScroll } = useSmoothScroll();
  const [scrolled, setScrolled] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);
  const moreRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasPausedRef = useRef(false);

  // Close menus immediately during render when route changes (browser back/forward or Link click)
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    if (mobileOpen) setMobileOpen(false);
    if (moreOpen) setMoreOpen(false);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Coordinate Lenis smooth-scroll pause/resume with mobile menu open state
  useEffect(() => {
    if (mobileOpen && !wasPausedRef.current) {
      pauseScroll();
      wasPausedRef.current = true;
    } else if (!mobileOpen && wasPausedRef.current) {
      resumeScroll();
      wasPausedRef.current = false;
    }
    return () => {
      if (wasPausedRef.current) {
        resumeScroll();
        wasPausedRef.current = false;
      }
    };
  }, [mobileOpen, pauseScroll, resumeScroll]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [moreOpen]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const isMoreActive = MORE_LINKS.some((l) => pathname.startsWith(l.href));

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 safe-top sm:px-6">
      <div
        className={`pointer-events-auto flex w-full max-w-[1180px] items-center justify-between gap-2 rounded-full transition-[height,background-color,border-color,box-shadow,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          scrolled
            ? "liquid-glass-pill-scrolled h-[50px] px-2.5 sm:px-3.5"
            : "liquid-glass-pill h-[56px] px-2.5 sm:h-[58px] sm:px-4"
        }`}
      >
        {/* Brand Wordmark */}
        <Link
          href="/"
          className="flex min-w-0 shrink items-center gap-2 rounded-full px-2 py-1 text-[#F5F5F7] transition-opacity hover:opacity-90"
          aria-label={`${brandName} Home`}
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF453A]" aria-hidden="true" />
          <span className="truncate whitespace-nowrap text-[13px] font-semibold tracking-[-0.015em] sm:text-[15px]">
            {brandName}
          </span>
        </Link>

        {/* Desktop Center Navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          {PRIMARY_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all duration-200 ${
                  active
                    ? "border border-white/[0.12] bg-white/[0.12] text-[#F5F5F7]"
                    : "border border-transparent text-[#C7C7CC] hover:bg-white/[0.06] hover:text-[#F5F5F7]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <div ref={moreRef} className="relative">
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              aria-controls="desktop-more-menu"
              onClick={() => setMoreOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all duration-200 ${
                isMoreActive || moreOpen
                  ? "border border-white/[0.12] bg-white/[0.10] text-[#F5F5F7]"
                  : "border border-transparent text-[#C7C7CC] hover:bg-white/[0.06] hover:text-[#F5F5F7]"
              }`}
            >
              More
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${moreOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            {moreOpen && (
              <div
                id="desktop-more-menu"
                role="menu"
                className="liquid-glass liquid-glass-sheet nav-dropdown-enter absolute right-0 top-[calc(100%+12px)] z-[60] w-72 rounded-[26px] p-2"
              >
                {MORE_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    role="menuitem"
                    href={link.href}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-start justify-between rounded-2xl px-3.5 py-2.5 transition-colors hover:bg-white/[0.09]"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-[#F5F5F7]">{link.label}</div>
                      <div className="text-[11px] text-[#8E8E93]">{link.desc}</div>
                    </div>
                    <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8E8E93]" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Desktop Right Controls */}
        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/donor"
            aria-label="Supporter account"
            title="Account"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.055] text-[#F5F5F7] transition-all hover:bg-white/[0.13] active:scale-[0.95]"
          >
            <User className="h-[17px] w-[17px]" aria-hidden="true" />
          </Link>
          <Link
            href="/support"
            className={`inline-flex items-center rounded-full bg-[#F5F5F7] px-5 text-[13px] font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97] ${
              scrolled ? "h-8" : "h-9"
            }`}
          >
            Support
          </Link>
        </div>

        {/* Mobile Compact Controls — Support pill + 40px accessible hamburger button */}
        <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
          <Link
            href="/support"
            className="inline-flex h-9 items-center rounded-full bg-[#F5F5F7] px-3.5 text-[12px] font-semibold text-[#080808] transition-transform active:scale-[0.96]"
          >
            Support
          </Link>

          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <button
                ref={triggerRef}
                type="button"
                aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-sheet"
                className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.08] text-[#F5F5F7] transition-all hover:bg-white/[0.16] active:scale-[0.94]"
              >
                {/* Animated hamburger-to-close glyph */}
                <span className="relative flex h-4 w-4 flex-col items-center justify-center" aria-hidden="true">
                  <span
                    className={`absolute h-[1.75px] w-4 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      mobileOpen ? "translate-y-0 rotate-45" : "-translate-y-[5px]"
                    }`}
                  />
                  <span
                    className={`absolute h-[1.75px] w-4 rounded-full bg-current transition-all duration-200 ${
                      mobileOpen ? "scale-x-0 opacity-0" : "opacity-100"
                    }`}
                  />
                  <span
                    className={`absolute h-[1.75px] w-4 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      mobileOpen ? "translate-y-0 -rotate-45" : "translate-y-[5px]"
                    }`}
                  />
                </span>
              </button>
            </Dialog.Trigger>

            <Dialog.Portal>
              <Dialog.Overlay className="nav-backdrop-enter fixed inset-0 z-[90] bg-black/72 backdrop-blur-md" />
              <Dialog.Content
                id="mobile-nav-sheet"
                aria-describedby={undefined}
                onCloseAutoFocus={(e) => {
                  e.preventDefault();
                  triggerRef.current?.focus();
                }}
                className="liquid-glass liquid-glass-sheet nav-sheet-enter fixed inset-x-3 bottom-3 z-[100] max-h-[84svh] overflow-y-auto overscroll-contain rounded-[32px] p-5 text-[#F5F5F7] safe-bottom sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-[480px] sm:-translate-x-1/2 sm:p-6"
              >
                <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
                <div className="flex items-center justify-between pb-4">
                  <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-[#F5F5F7]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF453A]" aria-hidden="true" />
                    {brandName}
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close navigation menu"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.08] text-[#F5F5F7] transition-colors hover:bg-white/[0.16]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>

                <nav aria-label="Mobile navigation" className="divide-y divide-white/[0.08]">
                  {MOBILE_PRIMARY_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={isActive(item.href) ? "page" : undefined}
                      className={`flex min-h-[42px] items-center justify-between py-2 text-[16px] font-medium transition-colors sm:min-h-[48px] sm:py-3 sm:text-[17px] ${
                        isActive(item.href) ? "text-[#FF453A]" : "text-[#F5F5F7] hover:text-white"
                      }`}
                    >
                      <span>{item.label}</span>
                      <ArrowUpRight className="h-4 w-4 text-[#8E8E93]" aria-hidden="true" />
                    </Link>
                  ))}
                  <div className="pt-4">
                    <div className="mb-2.5 text-xs font-medium text-[#8E8E93]">Support &amp; Policies</div>
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/announcements"
                        onClick={() => setMobileOpen(false)}
                        className="flex min-h-[44px] items-center rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs font-medium text-[#F5F5F7]"
                      >
                        Announcements
                      </Link>
                      <Link
                        href="/track"
                        onClick={() => setMobileOpen(false)}
                        className="flex min-h-[44px] items-center rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs font-medium text-[#F5F5F7]"
                      >
                        Track Support
                      </Link>
                      <Link
                        href="/policies/safeguarding-policy"
                        onClick={() => setMobileOpen(false)}
                        className="col-span-2 flex min-h-[44px] items-center rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs font-medium text-[#F5F5F7]"
                      >
                        Safeguarding
                      </Link>
                    </div>
                  </div>
                </nav>

                <div className="mt-5 grid grid-cols-2 gap-2.5">
                  <Link
                    href="/donor"
                    onClick={() => setMobileOpen(false)}
                    className="flex h-12 items-center justify-center rounded-full border border-white/[0.15] bg-white/[0.06] text-sm font-semibold text-[#F5F5F7]"
                  >
                    Account
                  </Link>
                  <Link
                    href="/support"
                    onClick={() => setMobileOpen(false)}
                    className="flex h-12 items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808]"
                  >
                    Support
                  </Link>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
