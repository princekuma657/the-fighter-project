import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

export default function NotFound() {
  return (
    <section className="relative flex min-h-[82vh] items-center justify-center overflow-hidden bg-[#050505] px-5 py-28 text-[#F5F5F7]">
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.20]"
        aria-hidden="true"
      >
        <Image
          src="/images/hero-ring.jpg"
          alt=""
          fill
          sizes="100vw"
          className="atmospheric-photo-mask object-cover object-center grayscale"
        />
      </div>

      <div className="liquid-glass relative z-10 w-full max-w-xl rounded-[32px] p-8 text-center sm:p-12">
        <p className="text-xs font-medium text-[#FF453A]">404 · Page not found</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
          Back to the corner.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#C7C7CC]">
          This page could not be found or is no longer available. Head back home or explore verified
          fighters needing equipment support.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#050505] transition-all hover:bg-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return home
          </Link>
          <Link
            href="/fighters"
            className="liquid-glass-overlay inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-medium text-[#F5F5F7] transition-all hover:bg-white/[0.12]"
          >
            Explore fighters
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
