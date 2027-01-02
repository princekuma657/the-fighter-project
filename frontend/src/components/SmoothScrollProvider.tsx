"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

interface SmoothScrollContextValue {
  pause: () => void;
  resume: () => void;
  scrollTo: (target: number | string | HTMLElement, options?: { immediate?: boolean; offset?: number }) => void;
  isActive: boolean;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  pause: () => {},
  resume: () => {},
  scrollTo: () => {},
  isActive: false,
});

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

/**
 * Native browser scrolling provider.
 * Preserves crisp OS/trackpad inertia, instant wheel response, and natural mobile touch
 * instead of hijacking scroll with heavy rubbery JS inertia.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pause = useCallback(() => {}, []);
  const resume = useCallback(() => {}, []);

  const scrollTo = useCallback(
    (target: number | string | HTMLElement, options?: { immediate?: boolean; offset?: number }) => {
      if (typeof window === "undefined") return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior: ScrollBehavior = options?.immediate || reduced ? "auto" : "smooth";
      if (typeof target === "number") {
        window.scrollTo({ top: target, behavior });
        return;
      }
      const el = typeof target === "string" ? document.querySelector(target) : target;
      if (el instanceof HTMLElement) {
        const top = el.getBoundingClientRect().top + window.scrollY + (options?.offset ?? 0);
        window.scrollTo({ top: Math.max(0, top), behavior });
      }
    },
    [],
  );

  const value = useMemo(() => ({ pause, resume, scrollTo, isActive: false }), [pause, resume, scrollTo]);

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>;
}
