"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { gsap, ScrollTrigger, isSmoothScrollEligible, prefersReducedMotion, registerGsapPlugins } from "@/lib/motion";

interface SmoothScrollContextValue {
  pause: () => void;
  resume: () => void;
  scrollTo: (target: number | string | HTMLElement, options?: { immediate?: boolean; offset?: number }) => void;
  isActive: boolean;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  pause: () => {},
  resume: () => {},
  scrollTo: (target) => {
    if (typeof window === "undefined") return;
    if (typeof target === "number") {
      window.scrollTo({ top: target, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    } else if (typeof target === "string") {
      document.querySelector(target)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    } else {
      target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  },
  isActive: false,
});

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

/**
 * Single coordinated Lenis + GSAP ScrollTrigger RAF loop:
 *   - autoRaf: false (NO duplicate RAF loops)
 *   - lenis.on('scroll', ScrollTrigger.update)
 *   - gsap.ticker.add(tick) calling lenis.raf(time * 1000)
 *   - gsap.ticker.lagSmoothing(0)
 * Fully cleaned up on route changes and React Strict Mode double-mounts.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);
  const pauseCountRef = useRef(0);
  const [isActive, setIsActive] = useState(false);

  const eligible = isSmoothScrollEligible(pathname);

  useEffect(() => {
    registerGsapPlugins();

    if (!eligible || prefersReducedMotion()) {
      lenisRef.current?.destroy();
      lenisRef.current = null;
      const raf = window.requestAnimationFrame(() => setIsActive(false));
      return () => window.cancelAnimationFrame(raf);
    }

    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.072,
      smoothWheel: true,
      syncTouch: false, // Preserve crisp native mobile touch scrolling
      wheelMultiplier: 0.9,
      touchMultiplier: 1.0,
      anchors: false,
    });
    lenisRef.current = lenis;

    if (pauseCountRef.current > 0) {
      lenis.stop();
    }

    const onScroll = () => ScrollTrigger.update();
    lenis.on("scroll", onScroll);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Intercept same-page hash anchors cleanly through Lenis
    const onAnchorClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!target) return;
      const hash = target.getAttribute("href");
      if (!hash || hash === "#") return;
      const el = document.querySelector(hash);
      if (el instanceof HTMLElement) {
        event.preventDefault();
        lenis.scrollTo(el, { offset: -80 });
      }
    };
    document.addEventListener("click", onAnchorClick);

    const setRaf = window.requestAnimationFrame(() => {
      setIsActive(true);
      ScrollTrigger.refresh();
    });

    return () => {
      window.cancelAnimationFrame(setRaf);
      document.removeEventListener("click", onAnchorClick);
      lenis.off("scroll", onScroll);
      gsap.ticker.remove(tick);
      lenis.destroy();
      if (lenisRef.current === lenis) {
        lenisRef.current = null;
      }
      setIsActive(false);
    };
  }, [eligible]);

  // Reset scroll position & refresh triggers cleanly across App Router navigations
  useEffect(() => {
    if (typeof window === "undefined") return;
    const raf = window.requestAnimationFrame(() => {
      if (lenisRef.current && !window.location.hash) {
        lenisRef.current.scrollTo(0, { immediate: true });
      }
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pathname]);

  const pause = useCallback(() => {
    pauseCountRef.current += 1;
    lenisRef.current?.stop();
  }, []);

  const resume = useCallback(() => {
    pauseCountRef.current = Math.max(0, pauseCountRef.current - 1);
    if (pauseCountRef.current === 0) {
      lenisRef.current?.start();
    }
  }, []);

  const scrollTo = useCallback(
    (target: number | string | HTMLElement, options?: { immediate?: boolean; offset?: number }) => {
      if (typeof window === "undefined") return;
      const lenis = lenisRef.current;
      if (lenis) {
        lenis.scrollTo(target, {
          immediate: options?.immediate ?? prefersReducedMotion(),
          offset: options?.offset ?? 0,
        });
        return;
      }
      const behavior: ScrollBehavior = options?.immediate || prefersReducedMotion() ? "auto" : "smooth";
      if (typeof target === "number") {
        window.scrollTo({ top: target, behavior });
      } else if (typeof target === "string") {
        document.querySelector(target)?.scrollIntoView({ behavior });
      } else {
        target.scrollIntoView({ behavior });
      }
    },
    [],
  );

  const value = useMemo(() => ({ pause, resume, scrollTo, isActive }), [pause, resume, scrollTo, isActive]);

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>;
}
