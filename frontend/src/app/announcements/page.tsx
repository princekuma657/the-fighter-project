import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Megaphone, Pin } from "lucide-react";
import { formatDateIn } from "@/lib/format";
import { getAnnouncements } from "@/server/api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Announcements",
  description:
    "Official announcements, equipment drive updates, delivery dispatches, and safeguarding notices from The Fighter Project.",
};

export default async function AnnouncementsPage() {
  const announcements = await getAnnouncements();

  return (
    <section className="relative min-h-screen overflow-hidden bg-[#050505] pb-24 pt-28 text-[#F5F5F7] sm:pt-36">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[500px] overflow-hidden opacity-25" aria-hidden="true">
        <Image
          src="/images/ring-entrance.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="atmospheric-photo-mask object-cover grayscale"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/40 via-[#050505]/70 to-[#050505]" />
      </div>

      <div className="relative z-10 mx-auto max-w-[920px] px-5 sm:px-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#B7E1BF]/25 bg-[#D7F0DC]/10 px-3.5 py-1 text-xs font-medium text-[#B7E1BF]">
          <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
          Official Board
        </div>

        <h1 className="mt-5 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-6xl">
          Announcements.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
          Equipment drive dispatches, platform updates, and verified safety notices published directly
          by The Fighter Project team. The latest pinned notice also appears in the green note tucked
          along the right edge.
        </p>

        <div className="mt-12 space-y-5">
          {announcements.length === 0 ? (
            <div className="liquid-glass rounded-[32px] p-8 sm:p-12">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.06] text-[#B7E1BF]">
                <Megaphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-5 text-xl font-semibold text-[#F5F5F7] sm:text-2xl">
                No announcements published yet.
              </h2>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#C7C7CC]">
                When our team posts an equipment drive, verified delivery update, or policy notice, it
                will appear here immediately — without fabricated placeholders or mock timelines.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/fighters"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808] transition-colors hover:bg-white"
                >
                  Explore Fighters
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/how-it-works"
                  className="inline-flex h-11 items-center rounded-full border border-white/[0.14] bg-white/[0.06] px-6 text-sm font-medium text-[#F5F5F7] hover:bg-white/[0.12]"
                >
                  How It Works
                </Link>
              </div>
            </div>
          ) : (
            announcements.map((item) => (
              <article
                key={item.id}
                className="liquid-glass rounded-[28px] p-6 sm:p-8"
              >
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="rounded-full border border-[#B7E1BF]/25 bg-[#D7F0DC]/12 px-3 py-0.5 font-medium text-[#D7F0DC]">
                    {item.category}
                  </span>
                  {item.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FF453A]/30 bg-[#FF453A]/12 px-2.5 py-0.5 font-medium text-[#FF857D]">
                      <Pin className="h-3 w-3" aria-hidden="true" />
                      Pinned
                    </span>
                  )}
                  <time dateTime={item.published_at} className="text-[#8E8E93]">
                    {formatDateIn(item.published_at)}
                  </time>
                </div>

                <h2 className="mt-3.5 text-xl font-semibold tracking-tight text-[#F5F5F7] sm:text-2xl">
                  {item.title}
                </h2>
                <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#C7C7CC]">
                  {item.body}
                </p>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
