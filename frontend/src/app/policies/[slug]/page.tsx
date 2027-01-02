import { notFound, redirect } from "next/navigation";
import { formatDateIn } from "@/lib/format";
import { getContentPage } from "@/server/api";

export const dynamic = "force-dynamic";

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "donation-policy") {
    redirect("/policies/support-policy");
  }
  const page = await getContentPage(slug);
  if (!page) notFound();

  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-3xl px-4 sm:px-8">
        <p className="text-xs font-medium text-[#FF453A]">
          Version {page.version} · Updated {formatDateIn(page.updated_at)}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
          {page.title}
        </h1>
        <div className="liquid-glass mt-8 whitespace-pre-line rounded-[28px] p-6 text-base leading-relaxed text-[#C7C7CC] sm:p-8">
          {page.body}
        </div>
      </div>
    </div>
  );
}
