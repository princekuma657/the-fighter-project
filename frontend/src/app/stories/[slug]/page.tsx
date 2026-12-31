import { notFound } from "next/navigation";
import { AdSlot } from "@/components/AdSlot";
import { formatDateIn } from "@/lib/format";
import { getStory } from "@/server/api";

export const dynamic = "force-dynamic";

export default async function StoryDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const story = await getStory(slug);
  if (!story) notFound();

  return (
    <article className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-3xl px-4 sm:px-8">
        <div className="text-xs font-medium text-[#FF453A]">
          Fighter story · {formatDateIn(story.published_at)}
        </div>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
          {story.title}
        </h1>
        <p className="mt-4 text-lg text-[#AEAEB2]">{story.excerpt}</p>
        <div className="mt-8 whitespace-pre-line text-base leading-relaxed text-[#E5E5EA]">
          {story.body}
        </div>
        {story.ads_eligible && (
          <div className="mt-14">
            <AdSlot placementKey="story_footer" />
          </div>
        )}
      </div>
    </article>
  );
}
