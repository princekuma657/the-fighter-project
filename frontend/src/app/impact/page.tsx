import Link from "next/link";
import { CheckCircle2, FileCheck2 } from "lucide-react";
import { formatDateIn, formatInr } from "@/lib/format";
import { getImpactStats, getPublicProofs } from "@/server/api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Our Impact" };

export default async function ImpactPage() {
  const [stats, proofs] = await Promise.all([getImpactStats(), getPublicProofs()]);

  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <p className="text-xs font-medium text-[#FF453A]">Verified outcomes</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-6xl">
          Our impact.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#C7C7CC] sm:text-base">
          Every figure below reflects confirmed support and completed equipment deliveries.
          Advertising revenue never inflates fighter support totals.
        </p>

        <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Fighters supported", value: stats ? String(stats.fighters_supported) : "—" },
            { label: "Published fighters", value: stats ? String(stats.published_fighters) : "—" },
            { label: "Verified support", value: stats ? formatInr(stats.verified_donations_paise) : "—" },
            { label: "Equipment delivered", value: stats ? String(stats.equipment_delivered) : "—" },
          ].map((m) => (
            <div key={m.label} className="liquid-glass rounded-[28px] p-5 sm:p-6">
              <div className="text-3xl font-semibold tabular-nums text-[#F5F5F7] sm:text-5xl">{m.value}</div>
              <div className="mt-2 text-xs text-[#C7C7CC]">{m.label}</div>
            </div>
          ))}
        </div>

        <h2 className="mt-20 text-3xl font-medium tracking-tight text-[#F5F5F7] sm:text-4xl">
          Delivery confirmations.
        </h2>
        {proofs.length > 0 ? (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {proofs.map((p) => (
              <div key={p.id} className="rounded-[28px] border border-white/[0.10] bg-[#111113] p-6">
                <div className="flex items-center gap-2 text-xs font-medium text-[#FF857D]">
                  <CheckCircle2 className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
                  Confirmed · {formatDateIn(p.confirmed_at)}
                </div>
                <h3 className="mt-3 text-xl font-bold text-[#F5F5F7]">{p.campaign_title}</h3>
                <p className="mt-2 text-sm text-[#AEAEB2]">{p.public_summary}</p>
                <p className="mt-2 text-xs text-[#8E8E93]">Condition: {p.condition_notes}</p>
                <Link href={`/fighters/${p.fighter_slug}`} className="editorial-link mt-4 text-xs font-semibold text-[#F5F5F7]">
                  {p.fighter_name} →
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div className="liquid-glass mt-8 flex items-start gap-4 rounded-[28px] p-7 sm:p-8">
            <FileCheck2 className="h-7 w-7 shrink-0 text-[#FF453A]" aria-hidden="true" />
            <div>
              <h3 className="text-xl font-bold text-[#F5F5F7]">No deliveries published yet.</h3>
              <p className="mt-1.5 max-w-xl text-sm text-[#AEAEB2]">
                Confirmed orders, shipment notes, and redacted receipts will appear here as soon as
                equipment reaches athletes.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
