import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileCheck2 } from "lucide-react";
import { CommissionExplainer } from "@/components/CommissionExplainer";
import { type ShowcaseItem } from "@/components/EquipmentShowcase";
import { EquipmentStoryScene } from "@/components/EquipmentStoryScene";
import { FighterGalleryScene } from "@/components/FighterGalleryScene";
import { HeroSection } from "@/components/HeroSection";
import { ImpactBubblesScene } from "@/components/ImpactBubblesScene";
import { InsideRingScene } from "@/components/InsideRingScene";
import { SpotlightArtwork } from "@/components/SpotlightArtwork";
import { formatDateIn, formatInr } from "@/lib/format";
import {
  getEquipmentCategories,
  getFighters,
  getImpactStats,
  getPublicConfig,
  getPublicProofs,
  getStories,
  getTransparencyReport,
} from "@/server/api";

export const dynamic = "force-dynamic";

const PRODUCT_SHOWCASE = [
  {
    slug: "gloves",
    tabLabel: "Gloves",
    title: "Boxing Gloves",
    description:
      "Properly padded sparring and bout gloves protect knuckles, wrists, and sparring partners — essential for stepping into any sanctioned ring safely.",
    specs: [
      "Full-grain leather exterior",
      "10 oz – 16 oz matched by weight class",
      "Multi-layer wrist & knuckle stabilization",
    ],
    image: "/images/product-gloves.webp",
  },
  {
    slug: "shoes",
    tabLabel: "Shoes",
    title: "Boxing Shoes",
    description:
      "Lightweight ring footwear builds confident footwork, pivoting balance, and ankle stability on canvas without wearing out quickly on concrete drills.",
    specs: [
      "High-top ankle support collar",
      "Non-slip canvas-grip rubber sole",
      "Breathable lightweight upper",
    ],
    image: "/images/product-shoes.webp",
  },
  {
    slug: "headguards",
    tabLabel: "Headguards",
    title: "Headguards",
    description:
      "Fitted protective headgear reduces impact risk during daily sparring sessions and helps young amateur athletes train consistently year-round.",
    specs: [
      "Cheek & brow impact reinforcement",
      "Multi-layer shock-absorbing foam",
      "Adjustable chin & rear lace lock",
    ],
    image: "/images/product-headguard.webp",
  },
  {
    slug: "training-equipment",
    tabLabel: "Training Kit",
    title: "Training Kit",
    description:
      "The everyday fundamentals that keep a gym running — fresh wraps, speed ropes, and durable mitts so fighters and coaches can put in clean rounds.",
    specs: [
      "Herringbone cotton hand wraps",
      "Weighted conditioning speed rope",
      "Curved coach focus mitts",
    ],
    image: "/images/product-training.webp",
  },
];

export default async function HomePage() {
  const [config, stats, featured, categories, stories, proofs, transparency] = await Promise.all([
    getPublicConfig(),
    getImpactStats(),
    getFighters({ featured: "true", per_page: "6" }),
    getEquipmentCategories(),
    getStories(),
    getPublicProofs(),
    getTransparencyReport(),
  ]);

  const catCountMap = new Map(categories.map((c) => [c.slug, c.active_campaign_count]));
  const showcaseItems: ShowcaseItem[] = PRODUCT_SHOWCASE.map((p) => ({
    ...p,
    activeCount: catCountMap.get(p.slug) ?? 0,
  }));

  return (
    <div className="bg-[#080808] text-[#F5F5F7]">
      {/* SCENE A — Signature Opening (independent FIGHT / FOR layers + boxer zoom) */}
      <HeroSection brandName={config.brand_name} livePaymentsEnabled={config.live_payments_enabled} />

      {/* SCENE B — Inside the Ring (full-bleed pinned zoom-crop cinema) */}
      <InsideRingScene />

      {/* SCENE C — Meet the Fighters (scroll-driven horizontal gallery) */}
      <FighterGalleryScene fighters={featured.items} />

      {/* SCENE D — Equipment Storytelling (masked dimensional product theatre) */}
      <EquipmentStoryScene items={showcaseItems} />

      {/* Interactive Cursor-Reveal Studio Spotlight */}
      <SpotlightArtwork />

      {/* SCENE E — Impact (orbital translucent glass bubbles + Anime.js counters) */}
      <ImpactBubblesScene stats={stats} />

      {/* Open Accounts & Proof — Continuous Canvas leading into Scene F Footer */}
      <section className="relative overflow-hidden bg-[#080808] py-20 sm:py-24">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.12]"
          aria-hidden="true"
        >
          <Image
            src="/images/equip-headguard.jpg"
            alt=""
            fill
            sizes="100vw"
            className="atmospheric-photo-mask object-cover object-center grayscale"
          />
        </div>

        <div className="relative z-10 mx-auto max-w-[1280px] space-y-20 px-5 sm:px-8">
          <CommissionExplainer />

          {stories.length > 0 && (
            <div>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-medium text-[#FF453A]">Editorial archive</p>
                  <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
                    Fighter stories.
                  </h2>
                </div>
                <Link href="/stories" className="editorial-link text-sm font-medium text-[#F5F5F7]">
                  Visit stories archive <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="mt-8 grid gap-5 md:grid-cols-3">
                {stories.slice(0, 3).map((s) => (
                  <Link
                    key={s.id}
                    href={`/stories/${s.slug}`}
                    className="liquid-glass liquid-glass-interactive block rounded-[28px] p-6"
                  >
                    <h3 className="text-base font-semibold text-[#F5F5F7]">{s.title}</h3>
                    <p className="mt-2 text-sm text-[#C7C7CC]">{s.excerpt}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-[#FF453A]">Verified deliveries</p>
            <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
              Proof of impact.
            </h2>
            {proofs.length > 0 ? (
              <div className="mt-8 grid gap-5 md:grid-cols-3">
                {proofs.slice(0, 6).map((p) => (
                  <div key={p.id} className="liquid-glass rounded-[28px] p-6">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#FF857D]">
                      <CheckCircle2 className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
                      Delivered · {formatDateIn(p.confirmed_at)}
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-[#F5F5F7]">{p.campaign_title}</h3>
                    <p className="mt-2 text-sm text-[#C7C7CC]">{p.public_summary}</p>
                    <Link href={`/fighters/${p.fighter_slug}`} className="editorial-link mt-4 text-xs font-semibold text-[#F5F5F7]">
                      {p.fighter_name} →
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="liquid-glass mt-8 flex flex-col items-start justify-between gap-4 rounded-[28px] p-6 sm:flex-row sm:items-center sm:p-8">
                <div className="flex items-start gap-4">
                  <FileCheck2 className="mt-0.5 h-6 w-6 shrink-0 text-[#FF453A]" aria-hidden="true" />
                  <p className="max-w-xl text-sm leading-relaxed text-[#C7C7CC]">
                    Confirmed delivery notes and redacted purchase receipts appear here once
                    equipment orders are fulfilled. Private addresses and donor details are never
                    shared publicly.
                  </p>
                </div>
                <Link href="/impact" className="editorial-link shrink-0 text-sm font-medium text-[#F5F5F7]">
                  See impact standards →
                </Link>
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-[#FF453A]">Open accounts</p>
                <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
                  Financial transparency.
                </h2>
              </div>
              <Link href="/transparency" className="editorial-link text-sm font-medium text-[#F5F5F7]">
                Full breakdown <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="liquid-glass mt-8 overflow-x-auto rounded-[28px] px-5 py-2 sm:px-8">
              <table className="w-full text-left text-sm">
                <tbody className="divide-y divide-white/[0.08]">
                  {[
                    { label: "Support received", val: transparency?.donations_received_paise },
                    { label: "Spent on equipment", val: transparency?.equipment_expenditure_paise },
                    { label: "Delivery & shipping costs", val: transparency?.delivery_expenditure_paise },
                    { label: "Payment processing fees", val: transparency?.payment_processing_charges_paise },
                    { label: "Advertising income (operating support)", val: transparency?.advertising_income_received_paise },
                    { label: "Operating expenses", val: transparency?.operating_expenses_paise },
                    { label: "Refunds returned to supporters", val: transparency?.refunds_paise },
                    { label: "Restricted funds remaining", val: transparency?.remaining_restricted_funds_paise },
                  ].map((r) => (
                    <tr key={r.label}>
                      <td className="py-4 pr-4 text-[#C7C7CC]">{r.label}</td>
                      <td className="py-4 text-right text-base font-semibold tabular-nums text-[#F5F5F7] sm:text-lg">
                        {r.val !== undefined ? formatInr(r.val) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-xs text-[#8E8E93]">
              Advertising income supports operating costs only and is tracked separately from
              fighter support funds.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
