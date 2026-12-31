import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  HeartHandshake,
  PackageCheck,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react";
import { CommissionExplainer } from "@/components/CommissionExplainer";
import { EquipmentShowcase, type ShowcaseItem } from "@/components/EquipmentShowcase";
import { FighterCard } from "@/components/FighterCard";
import { HeroSection } from "@/components/HeroSection";
import { Reveal } from "@/components/Reveal";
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

const EDITORIAL_FRAMES = [
  {
    num: "01",
    label: "Preparation",
    caption: "Every round starts long before the bell — with wraps that protect the hands.",
    src: "/images/story-handwraps.webp",
    alt: "Close-up of a fighter's hands wrapping deep crimson cotton hand wraps in dawn sunlight",
  },
  {
    num: "02",
    label: "Discipline",
    caption: "Quiet morning gyms, heavy bags, and relentless repetition build ring confidence.",
    src: "/images/story-heavybag.webp",
    alt: "Monochrome photograph of a weathered leather punching bag hanging in a quiet concrete gym",
  },
  {
    num: "03",
    label: "The Ring",
    caption: "Talent earns the spotlight. Safe, reliable equipment makes sure nothing holds them back.",
    src: "/images/story-ringwalk.webp",
    alt: "Empty boxing ring corner with crimson and black ropes under a single overhead spotlight",
  },
];

const HOW_STEPS = [
  {
    num: "01",
    title: "Every fighter is verified first",
    body: "Athletes do not sign up publicly. Our team checks identity, club membership, and written consent before any profile goes live — with guardian consent required for minors.",
  },
  {
    num: "02",
    title: "Pick the exact gear they need",
    body: "Sponsor gloves, shoes, headguards, or training kits in INR. Give any amount toward a campaign or cover the remaining balance with zero platform commission.",
  },
  {
    num: "03",
    title: "We buy and ship directly",
    body: "Support funds are never sent as cash to fighters. We purchase equipment from vetted vendors under two-person financial approval.",
  },
  {
    num: "04",
    title: "Follow every delivery",
    body: "Track shipment status, condition notes, and redacted purchase receipts inside your donor account or private guest link.",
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

  const impactCards = [
    {
      label: "Fighters supported",
      value: stats ? String(stats.fighters_supported) : "—",
      icon: Users,
    },
    {
      label: "Equipment delivered",
      value: stats ? String(stats.equipment_delivered) : "—",
      icon: PackageCheck,
    },
    {
      label: "Verified support",
      value: stats ? formatInr(stats.verified_donations_paise) : "—",
      icon: HeartHandshake,
    },
    {
      label: "Active campaigns",
      value: stats ? String(stats.active_campaigns) : "—",
      icon: Target,
    },
  ];

  return (
    <div className="bg-[#050505] text-[#F5F5F7]">
      {/* 1. Approved Vivid-Red Signature Hero — FIGHT FOR behind transparent boxer cutout */}
      <HeroSection brandName={config.brand_name} livePaymentsEnabled={config.live_payments_enabled} />

      {/* 2. Impact Section — Liquid Glass bubbles over faint monochrome ring atmosphere */}
      <section id="impact-overview" className="relative overflow-hidden bg-[#050505] py-20 sm:py-28">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.22]"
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

        <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8">
          <Reveal>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-[#FF453A]">Verified impact</p>
                <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
                  Small contributions. Real impact.
                </h2>
              </div>
              <Link href="/transparency" className="editorial-link text-sm font-medium text-[#F5F5F7]">
                View public accounts <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>

          <div className="mt-10 grid grid-cols-2 items-stretch gap-3.5 sm:gap-5 lg:grid-cols-4">
            {impactCards.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.label} delayMs={idx * 55} className="flex">
                  <div className="liquid-glass liquid-glass-interactive flex h-full w-full flex-col justify-between rounded-[28px] p-5 hover:-translate-y-1 sm:p-7">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.06] text-[#F5F5F7]">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <div className="mt-8 sm:mt-10">
                      <div className="text-3xl font-semibold tabular-nums tracking-tight text-[#F5F5F7] sm:text-5xl">
                        {item.value}
                      </div>
                      <div className="mt-2 text-xs font-medium text-[#C7C7CC] sm:text-sm">
                        {item.label}
                      </div>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>

          <p className="mt-6 text-xs leading-relaxed text-[#98989D]">
            {!stats
              ? "Live totals will appear here as soon as our records service is connected. No placeholder numbers are ever displayed."
              : stats.verified_donations_count === 0
                ? "No live support has been confirmed yet. Every counter updates automatically from verified records."
                : `${stats.verified_donations_count} confirmed ${stats.verified_donations_count === 1 ? "support contribution" : "support contributions"} recorded so far.`}
          </p>
        </div>
      </section>

      {/* 3. Featured Fighters — Continuous canvas + atmospheric texture behind glass */}
      <section className="relative overflow-hidden bg-[#050505] py-20 sm:py-28">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.20]"
          aria-hidden="true"
        >
          <Image
            src="/images/story-training.jpg"
            alt=""
            fill
            sizes="100vw"
            className="atmospheric-photo-mask object-cover object-center grayscale"
          />
        </div>

        <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8">
          <Reveal>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-[#FF453A]">Verified athletes</p>
                <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
                  Meet the next generation.
                </h2>
              </div>
              <Link href="/fighters" className="editorial-link text-sm font-medium text-[#F5F5F7]">
                Explore all fighters <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>

          {featured.items.length > 0 ? (
            <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featured.items.map((fighter) => (
                <FighterCard key={fighter.id} fighter={fighter} />
              ))}
            </div>
          ) : (
            <Reveal delayMs={70}>
              <div className="liquid-glass mt-10 grid overflow-hidden rounded-[32px] lg:grid-cols-12">
                <div className="flex flex-col justify-center p-7 sm:p-12 lg:col-span-7">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3.5 py-1 text-xs font-medium text-[#F5F5F7]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#FF453A]" aria-hidden="true" />
                    Verification in progress
                  </span>
                  <h3 className="mt-5 text-2xl font-medium tracking-tight text-[#F5F5F7] sm:text-4xl">
                    Verified fighter profiles are on the way.
                  </h3>
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
                    We never create fictional fighters or use stock portraits as real beneficiaries.
                    Each athlete appears here only after our team confirms club affiliation,
                    equipment need, and written consent.
                  </p>
                  <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                    <Link
                      href="/how-it-works"
                      className="inline-flex h-11 items-center justify-center rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#050505] transition-all hover:bg-white active:scale-[0.97]"
                    >
                      How verification works
                    </Link>
                    <Link
                      href="/policies/safeguarding-policy"
                      className="liquid-glass-overlay inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-medium text-[#F5F5F7] transition-all hover:bg-white/[0.12] active:scale-[0.97]"
                    >
                      Safeguarding policy
                    </Link>
                  </div>
                </div>

                {/* Decorative equipment photography (never presented as a beneficiary) */}
                <div className="relative min-h-[260px] overflow-hidden lg:col-span-5 lg:min-h-full">
                  <Image
                    src="/images/equip-gloves.jpg"
                    alt="Decorative studio photograph of deep red leather boxing gloves"
                    fill
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505]/70 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#050505]/65 lg:via-transparent"
                    aria-hidden="true"
                  />
                  <span className="liquid-glass-overlay absolute bottom-4 right-4 rounded-full px-3 py-1 text-[11px] font-medium text-[#F5F5F7]">
                    Equipment showcase
                  </span>
                </div>
              </div>
            </Reveal>
          )}
        </div>
      </section>

      {/* 4. Equipment Showcase — Glass framing Apple-style studio products */}
      <section className="relative overflow-hidden bg-[#050505] py-20 sm:py-28">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.14]"
          aria-hidden="true"
        >
          <Image
            src="/images/equip-shoes.jpg"
            alt=""
            fill
            sizes="100vw"
            className="atmospheric-photo-mask object-cover object-center grayscale"
          />
        </div>

        <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-medium text-[#FF453A]">Direct gear sponsorship</p>
              <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
                Built for the ring.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
                Every contribution goes toward specific boxing equipment — purchased from vetted
                vendors and delivered directly to athletes with zero commission.
              </p>
            </div>
          </Reveal>

          <EquipmentShowcase items={showcaseItems} />
        </div>
      </section>

      {/* 5. How It Works — Equal-height Liquid Glass steps + 0% Commission explainer */}
      <section className="relative bg-[#050505] py-20 sm:py-24">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <Reveal>
            <p className="text-xs font-medium text-[#FF453A]">Simple &amp; accountable</p>
            <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
              How it works.
            </h2>
          </Reveal>

          <div className="mt-10 grid items-stretch gap-5 md:grid-cols-2 lg:grid-cols-4">
            {HOW_STEPS.map((step, idx) => (
              <Reveal key={step.num} delayMs={idx * 50} className="flex">
                <div className="liquid-glass flex h-full w-full flex-col rounded-[28px] p-6 sm:p-7">
                  <span className="text-sm font-semibold tabular-nums text-[#FF453A]">{step.num}</span>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight text-[#F5F5F7]">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#C7C7CC]">{step.body}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delayMs={100}>
            <CommissionExplainer />
          </Reveal>
        </div>
      </section>

      {/* 6. Fighter Stories — 3-Frame Documentary Editorial Photo Strip */}
      <section className="relative bg-[#050505] py-20 sm:py-28">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <Reveal>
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
          </Reveal>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {EDITORIAL_FRAMES.map((frame, idx) => (
              <Reveal key={frame.num} delayMs={idx * 65} className="flex">
                <figure className="liquid-glass liquid-glass-interactive group flex h-full w-full flex-col overflow-hidden rounded-[28px] p-3">
                  <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[20px]">
                    <Image
                      src={frame.src}
                      alt={frame.alt}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                    />
                  </div>
                  <figcaption className="flex flex-1 flex-col px-2 pb-2 pt-4">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <span className="tabular-nums text-[#FF453A]">{frame.num}</span>
                      <span className="text-[#F5F5F7]">{frame.label}</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#C7C7CC] sm:text-sm">
                      {frame.caption}
                    </p>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>

          {stories.length > 0 ? (
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {stories.slice(0, 3).map((s) => (
                <Link
                  key={s.id}
                  href={`/stories/${s.slug}`}
                  className="liquid-glass liquid-glass-interactive block rounded-[24px] p-5"
                >
                  <h3 className="text-base font-semibold text-[#F5F5F7]">{s.title}</h3>
                  <p className="mt-1 text-sm text-[#C7C7CC]">{s.excerpt}</p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-xs leading-relaxed text-[#98989D]">
              Illustrative documentary photography — real athlete stories are written with each
              fighter&apos;s permission and published here only once verified.
            </p>
          )}
        </div>
      </section>

      {/* 7. Proof of Impact & Financial Transparency over faint atmospheric texture */}
      <section className="relative overflow-hidden bg-[#050505] py-20 sm:py-24">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.14]"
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
          <div>
            <Reveal>
              <p className="text-xs font-medium text-[#FF453A]">Verified deliveries</p>
              <h2 className="mt-2 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-5xl">
                Proof of impact.
              </h2>
            </Reveal>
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
            <Reveal>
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
            </Reveal>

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
                    { label: "Refunds returned to donors", val: transparency?.refunds_paise },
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
            <p className="mt-4 text-xs text-[#98989D]">
              Advertising income supports operating costs only and is tracked separately from
              fighter support funds.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
