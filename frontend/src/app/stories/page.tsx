import Link from "next/link";
import { AdSlot } from "@/components/AdSlot";
import { formatDateIn } from "@/lib/format";
import { getStories } from "@/server/api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fighter Stories" };

export default async function StoriesPage() {
  const stories = await getStories();
  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-[1040px] px-4 sm:px-8">
        <p className="text-xs font-medium text-[#FF453A]">Editorial archive</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-6xl">
          Fighter stories.
        </h1>
        {stories.length > 0 ? (
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {stories.map((s) => (
              <Link
                key={s.id}
                href={`/stories/${s.slug}`}
                className="rounded-[28px] border border-white/[0.10] bg-[#111113] p-7 transition-colors hover:border-white/25"
              >
                <div className="text-xs text-[#8E8E93]">{formatDateIn(s.published_at)}</div>
                <h2 className="mt-2 text-2xl font-bold text-[#F5F5F7]">{s.title}</h2>
                <p className="mt-2 text-sm text-[#AEAEB2]">{s.excerpt}</p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="liquid-glass mt-12 rounded-[32px] p-8 sm:p-10">
            <h2 className="text-2xl font-bold text-[#F5F5F7]">No stories published yet.</h2>
            <p className="mt-2 max-w-xl text-sm text-[#AEAEB2]">
              Every story shared here is written with the athlete&apos;s permission and verified by
              our editorial team.
            </p>
          </div>
        )}
        <div className="mt-14">
          <AdSlot placementKey="story_footer" />
        </div>
      </div>
    </div>
  );
}
