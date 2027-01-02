import Link from "next/link";
import { AdSlot } from "@/components/AdSlot";

export const metadata = { title: "How It Works" };

const STEPS = [
  {
    n: "01",
    t: "Athletes are verified by our team",
    d: "Fighters do not sign up publicly. Authorized reviewers confirm identity, club affiliation, equipment need, and written consent — with guardian consent required for minors.",
  },
  {
    n: "02",
    t: "Every rupee funds specific gear",
    d: "Contributions link directly to boxing gloves, shoes, headguards, protective equipment, or training kits. Platform commission is zero.",
  },
  {
    n: "03",
    t: "No direct cash transfers",
    d: "We never send support funds straight to fighters. Equipment is purchased from vetted vendors under two-person financial approval.",
  },
  {
    n: "04",
    t: "Tracked delivery and clear proof",
    d: "Shipment updates, condition notes, and redacted receipts appear on your supporter dashboard or private guest tracking page.",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-[1040px] px-4 sm:px-8">
        <p className="text-xs font-medium text-[#FF453A]">Process &amp; safeguarding</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-6xl">
          How it works.
        </h1>
        <div className="mt-10 space-y-4">
          {STEPS.map((s) => (
            <div key={s.n} className="liquid-glass grid gap-4 rounded-[28px] p-6 sm:grid-cols-6 sm:items-start sm:p-7">
              <div className="text-2xl font-semibold tabular-nums text-[#FF453A] sm:col-span-1">{s.n}</div>
              <div className="sm:col-span-5">
                <h2 className="text-xl font-bold text-[#F5F5F7]">{s.t}</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#AEAEB2]">{s.d}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/fighters" className="inline-flex h-12 items-center rounded-full bg-[#F5F5F7] px-7 text-sm font-semibold text-[#080808]">
            Explore fighters
          </Link>
          <Link href="/policies/safeguarding-policy" className="inline-flex h-12 items-center rounded-full border border-white/[0.14] bg-white/[0.06] px-7 text-sm font-medium text-[#F5F5F7]">
            Safeguarding policy
          </Link>
        </div>

        <div className="mt-14">
          <AdSlot placementKey="public_content_footer" />
        </div>
      </div>
    </div>
  );
}
