import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { AdSlot } from "@/components/AdSlot";
import { FighterCard } from "@/components/FighterCard";
import { getEquipmentCategories, getFighters } from "@/server/api";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Fighters",
  description: "Explore verified fighters in India needing equipment sponsorship.",
};

const CATEGORIES = ["", "Youth", "Junior", "Elite", "Women", "Para-Boxing", "Amateur"];
const INDIAN_STATES = [
  "Haryana", "Punjab", "Manipur", "Assam", "Maharashtra", "Delhi",
  "Tamil Nadu", "Karnataka", "Uttar Pradesh", "Rajasthan", "West Bengal", "Mizoram",
];

export default async function FightersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const [results, categories] = await Promise.all([
    getFighters({
      q: params.q,
      state: params.state,
      category: params.category,
      equipment: params.equipment,
      funding_status: params.funding_status,
      sort: params.sort,
      page: params.page,
      per_page: "12",
    }),
    getEquipmentCategories(),
  ]);

  const activeCategory = params.category ?? "";
  const currentPage = results.page;
  const totalPages = Math.max(1, Math.ceil(results.total / results.per_page));

  const buildUrl = (overrides: Record<string, string>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) qs.set(k, v);
    }
    for (const [k, v] of Object.entries(overrides)) {
      if (v) qs.set(k, v);
      else qs.delete(k);
    }
    const s = qs.toString();
    return s ? `/fighters?${s}` : "/fighters";
  };

  return (
    <div className="relative overflow-hidden bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] overflow-hidden opacity-[0.30]" aria-hidden="true">
        <Image src="/images/ring-entrance.webp" alt="" fill priority sizes="100vw" className="atmospheric-photo-mask object-cover object-center" />
      </div>
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-8">
        <div className="border-b border-white/[0.10] pb-7 sm:pb-8">
          <p className="text-xs font-medium text-[#FF453A]">Verified athletes</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-6xl">
            Meet the fighters.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
            Browse verified fighters across India and sponsor specific gear — no account needed.
          </p>
        </div>

        {/* iOS Segmented Category Bubbles */}
        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2" role="navigation" aria-label="Filter by boxing category">
          <div className="liquid-glass-pill inline-flex shrink-0 items-center gap-1 rounded-full p-1">
            {CATEGORIES.map((cat) => {
              const selected = activeCategory === cat;
              return (
                <Link
                  key={cat || "all"}
                  href={buildUrl({ category: cat, page: "1" })}
                  className={`whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                    selected
                      ? "bg-[#F5F5F7] text-[#050505]"
                      : "text-[#C7C7CC] hover:text-[#F5F5F7]"
                  }`}
                >
                  {cat || "All"}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Regional Quick-Filter Ribbon */}
        <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-2" role="navigation" aria-label="Quick filter by Indian state">
          <Link
            href={buildUrl({ state: "", page: "1" })}
            className={`shrink-0 rounded-full border px-3.5 py-1 text-[11px] font-medium transition-all ${
              !params.state
                ? "border-[#FF453A]/60 bg-[#FF453A]/15 text-[#F5F5F7]"
                : "border-white/[0.10] bg-white/[0.03] text-[#C7C7CC] hover:text-[#F5F5F7]"
            }`}
          >
            All India
          </Link>
          {INDIAN_STATES.slice(0, 9).map((st) => {
            const selected = (params.state ?? "").toLowerCase() === st.toLowerCase();
            return (
              <Link
                key={st}
                href={buildUrl({ state: st, page: "1" })}
                className={`shrink-0 rounded-full border px-3.5 py-1 text-[11px] font-medium transition-all ${
                  selected
                    ? "border-[#FF453A]/60 bg-[#FF453A]/15 text-[#F5F5F7]"
                    : "border-white/[0.10] bg-white/[0.03] text-[#C7C7CC] hover:text-[#F5F5F7]"
                }`}
              >
                {st}
              </Link>
            );
          })}
        </div>

        {/* Filter Bar */}
        <form
          action="/fighters"
          method="get"
          aria-label="Filter fighters"
          className="liquid-glass mt-4 grid gap-3 rounded-[28px] p-4 sm:grid-cols-2 lg:grid-cols-6"
        >
          {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
          <label className="relative flex items-center lg:col-span-2">
            <span className="sr-only">Search fighters</span>
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#8E8E93]" aria-hidden="true" />
            <input
              type="search"
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Search name, city, or state"
              className="ios-bubble-input h-10 w-full rounded-full pl-10 pr-4 text-sm"
            />
          </label>
          <select name="state" aria-label="State" defaultValue={params.state ?? ""} className="ios-bubble-input h-10 rounded-full px-4 text-sm">
            <option value="" className="bg-[#1C1C1E]">All states</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s} className="bg-[#1C1C1E]">{s}</option>
            ))}
          </select>
          <select name="equipment" aria-label="Equipment" defaultValue={params.equipment ?? ""} className="ios-bubble-input h-10 rounded-full px-4 text-sm">
            <option value="" className="bg-[#1C1C1E]">All equipment</option>
            {categories.map((cat) => (
              <option key={cat.slug} value={cat.slug} className="bg-[#1C1C1E]">{cat.name}</option>
            ))}
          </select>
          <select name="funding_status" aria-label="Funding status" defaultValue={params.funding_status ?? ""} className="ios-bubble-input h-10 rounded-full px-4 text-sm">
            <option value="" className="bg-[#1C1C1E]">All statuses</option>
            <option value="active" className="bg-[#1C1C1E]">Actively funding</option>
            <option value="funded" className="bg-[#1C1C1E]">Funded</option>
            <option value="delivered" className="bg-[#1C1C1E]">Delivered</option>
          </select>
          <div className="flex gap-2">
            <button type="submit" className="h-10 flex-1 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] hover:bg-white">
              Apply
            </button>
            <Link href="/fighters" className="inline-flex h-10 items-center justify-center rounded-full border border-white/[0.12] px-3.5 text-xs font-medium text-[#AEAEB2] hover:text-[#F5F5F7]">
              Reset
            </Link>
          </div>
        </form>

        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-9">
            <div className="mb-6 flex items-center justify-between text-xs text-[#8E8E93]">
              <span>
                {results.total} {results.total === 1 ? "verified athlete" : "verified athletes"}
              </span>
              <div className="flex items-center gap-4">
                <Link href={buildUrl({ sort: "recent" })} className={params.sort !== "progress_desc" && params.sort !== "progress_asc" ? "font-semibold text-[#F5F5F7]" : "hover:text-[#F5F5F7]"}>Recent</Link>
                <Link href={buildUrl({ sort: "progress_desc" })} className={params.sort === "progress_desc" ? "font-semibold text-[#F5F5F7]" : "hover:text-[#F5F5F7]"}>Most funded</Link>
                <Link href={buildUrl({ sort: "progress_asc" })} className={params.sort === "progress_asc" ? "font-semibold text-[#F5F5F7]" : "hover:text-[#F5F5F7]"}>Needs most</Link>
              </div>
            </div>

            {results.items.length > 0 ? (
              <div className="grid gap-8 sm:grid-cols-2">
                {results.items.map((fighter) => (
                  <FighterCard key={fighter.id} fighter={fighter} />
                ))}
              </div>
            ) : (
              <div className="liquid-glass rounded-[32px] p-10 text-center sm:p-16">
                <p className="text-xs font-medium text-[#FF453A]">Safeguarding first</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#F5F5F7] sm:text-3xl">
                  No published fighters match yet.
                </h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#C7C7CC]">
                  Try clearing your filters. Profiles appear here only after our team verifies
                  identity, club affiliation, and written consent.
                </p>
                <Link href="/fighters" className="mt-7 inline-flex h-11 items-center rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#050505]">
                  Clear filters
                </Link>
              </div>
            )}

            {totalPages > 1 && (
              <nav aria-label="Pagination" className="mt-12 flex items-center justify-between border-t border-white/[0.10] pt-6">
                <Link href={buildUrl({ page: String(Math.max(1, currentPage - 1)) })} className={`rounded-full border border-white/[0.14] px-5 py-2 text-xs font-medium ${currentPage <= 1 ? "pointer-events-none opacity-40" : "hover:bg-white/10"}`}>
                  Previous
                </Link>
                <span className="text-xs text-[#8E8E93]">Page {currentPage} of {totalPages}</span>
                <Link href={buildUrl({ page: String(Math.min(totalPages, currentPage + 1)) })} className={`rounded-full border border-white/[0.14] px-5 py-2 text-xs font-medium ${currentPage >= totalPages ? "pointer-events-none opacity-40" : "hover:bg-white/10"}`}>
                  Next
                </Link>
              </nav>
            )}
          </div>

          <aside className="space-y-6 lg:col-span-3">
            <AdSlot placementKey="directory_sidebar" />
            <div className="liquid-glass rounded-[28px] p-6">
              <p className="text-xs font-medium text-[#FF453A]">Zero commission</p>
              <h2 className="mt-2 text-xl font-bold text-[#F5F5F7]">No cash transfers.</h2>
              <p className="mt-2 text-xs leading-relaxed text-[#AEAEB2]">
                Every rupee sponsors verified equipment — purchased from vetted vendors and
                delivered straight to the athlete&apos;s gym.
              </p>
              <Link href="/transparency" className="editorial-link mt-5 text-xs font-semibold text-[#F5F5F7]">
                View public accounts →
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
