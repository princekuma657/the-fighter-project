"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, ChevronDown, Menu, User, X } from "lucide-react";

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

const MORE_LINKS = [
  { href: "/transparency", label: "Transparency", desc: "Public accounts & allocations" },
  { href: "/stories", label: "Fighter Stories", desc: "Documentary dispatches" },
  { href: "/track", label: "Track Support", desc: "Private receipt & delivery status" },
  { href: "/policies/safeguarding-policy", label: "Safeguarding", desc: "Athlete consent & protection" },
  { href: "/policies/donation-policy", label: "Donation Policy", desc: "Zero-commission terms" },
];

/**
 * Translucent black floating iOS bubble navbar.
 * Uses Inter (never condensed sports font) for refined Apple-style readability.
 */
export function Navbar({ brandName }: NavbarProps) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 safe-top sm:px-6"
    >
      <div
        className={`pointer-events-auto flex w-full max-w-[1180px] items-center justify-between rounded-full transition-all duration-300 ${
          scrolled
            ? "liquid-glass-pill-scrolled h-[50px] px-3 sm:px-3.5"
            : "liquid-glass-pill h-[56px] px-3 sm:h-[58px] sm:px-4"
        }`}
      >
        {/* Wordmark */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-full px-2 py-1 text-[#F5F5F7] transition-opacity hover:opacity-90"
          aria-label={`${brandName} Home`}
        >
          <span className="h-2 w-2 rounded-full bg-[#FF453A]" aria-hidden="true" />
          <span className="whitespace-nowrap text-[13px] font-semibold tracking-[-0.015em] sm:text-[15px]">
            {brandName}
          </span>
        </Link>

        {/* Center Navigation with Animated Active Bubble */}
        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          {PRIMARY_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                  active ? "text-[#F5F5F7]" : "text-[#AEAEB2] hover:text-[#F5F5F7]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-bubble"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full border border-white/[0.1] bg-white/[0.12]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}

          <div ref={moreRef} className="relative">
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              onClick={() => setMoreOpen((v) => !v)}
              className={`relative inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                isMoreActive || moreOpen ? "text-[#F5F5F7]" : "text-[#AEAEB2] hover:text-[#F5F5F7]"
              }`}
            >
              More
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${moreOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            <AnimatePresence>
              {moreOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="liquid-glass absolute right-0 top-[calc(100%+12px)] w-72 rounded-[26px] p-2"
                >
                  {MORE_LINKS.map((link) => (
                    <Link
                      key={link.href}
                      role="menuitem"
                      href={link.href}
                      onClick={() => setMoreOpen(false)}
                      className="flex items-start justify-between rounded-2xl px-3.5 py-2.5 transition-colors hover:bg-white/[0.08]"
                    >
                      <div>
                        <div className="text-[13px] font-semibold text-[#F5F5F7]">{link.label}</div>
                        <div className="text-[11px] text-[#8E8E93]">{link.desc}</div>
                      </div>
                      <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 text-[#8E8E93]" aria-hidden="true" />
                    </Link>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>

        {/* Right Controls: Circular Account + White Rounded Donate */}
        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/donor"
            aria-label="Donor account"
            title="Account"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.055] text-[#F5F5F7] transition-all hover:bg-white/[0.12] active:scale-[0.95]"
          >
            <User className="h-[17px] w-[17px]" aria-hidden="true" />
          </Link>
          <Link
            href="/donate"
            className={`inline-flex items-center rounded-full bg-[#F5F5F7] px-5 text-[13px] font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97] ${
              scrolled ? "h-8" : "h-9"
            }`}
          >
            Support
          </Link>
        </div>

        {/* Mobile Compact Pill */}
        <div className="flex items-center gap-1.5 lg:hidden">
          <Link
            href="/donate"
            className="inline-flex h-8 items-center rounded-full bg-[#F5F5F7] px-3.5 text-[12px] font-semibold text-[#080808]"
          >
            Support
          </Link>
          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#F5F5F7] hover:bg-white/[0.1]"
              >
                {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-md" />
              <Dialog.Content
                aria-describedby={undefined}
                className="liquid-glass fixed inset-x-3 bottom-3 z-[100] max-h-[86svh] overflow-y-auto rounded-[32px] p-5 text-[#F5F5F7] safe-bottom sm:p-6"
              >
                <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
                <div className="flex items-center justify-between pb-4">
                  <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-[#F5F5F7]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF453A]" aria-hidden="true" />
                    {brandName}
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close navigation menu"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-[#F5F5F7]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>

                <nav aria-label="Mobile" className="divide-y divide-white/[0.08]">
                  {PRIMARY_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between py-3.5 text-lg font-medium ${
                        isActive(item.href) ? "text-[#FF453A]" : "text-[#F5F5F7]"
                      }`}
                    >
                      <span>{item.label}</span>
                      <ArrowUpRight className="h-4 w-4 text-[#8E8E93]" aria-hidden="true" />
                    </Link>
                  ))}
                  <div className="py-3.5">
                    <div className="mb-2.5 text-xs font-medium text-[#8E8E93]">More</div>
                    <div className="grid gap-2">
                      {MORE_LINKS.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setMobileOpen(false)}
                          className="block rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm font-medium text-[#F5F5F7]"
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </nav>

                <div className="mt-5 grid grid-cols-2 gap-2.5">
                  <Link
                    href="/donor"
                    onClick={() => setMobileOpen(false)}
                    className="flex h-11 items-center justify-center rounded-full border border-white/[0.15] bg-white/[0.06] text-xs font-semibold text-[#F5F5F7]"
                  >
                    Donor Account
                  </Link>
                  <Link
                    href="/donate"
                    onClick={() => setMobileOpen(false)}
                    className="flex h-11 items-center justify-center rounded-full bg-[#F5F5F7] text-xs font-semibold text-[#080808]"
                  >
                    Support
                  </Link>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </motion.header>
  );
}
