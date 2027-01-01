"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

let registered = false;

export function registerGsapPlugins() {
  if (typeof window === "undefined" || registered) return;
  gsap.registerPlugin(ScrollTrigger, SplitText, Flip, useGSAP);
  registered = true;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const DISABLED_SMOOTH_SCROLL_PREFIXES = [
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
 * Lenis smooth scrolling runs strictly on eligible public editorial routes.
 * Disabled on checkout, authentication, private tracking, donor, and admin pages.
 */
export function isSmoothScrollEligible(pathname: string): boolean {
  return !DISABLED_SMOOTH_SCROLL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export { gsap, ScrollTrigger, SplitText, Flip, useGSAP };
