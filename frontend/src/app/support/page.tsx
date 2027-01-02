import { DonateForm } from "@/components/DonateForm";
import { getPublicConfig } from "@/server/api";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Support a Fighter",
  robots: { index: false, follow: false },
};

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; amount?: string }>;
}) {
  const [params, config] = await Promise.all([searchParams, getPublicConfig()]);
  const initialAmount = Number(params.amount || 0);

  return (
    <div className="relative overflow-hidden bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-3xl px-4 sm:px-8">
        <h1 className="text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
          Sponsor equipment.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#C7C7CC]">
          No account is required. Contributions stay reserved for the chosen fighter&apos;s gear
          and are never transferred as cash. Platform commission is zero.
        </p>
        <div className="mt-8">
          <DonateForm
            initialCampaignId={params.campaign || ""}
            initialAmountPaise={Number.isFinite(initialAmount) ? initialAmount : 0}
            livePaymentsEnabled={config.live_payments_enabled}
            paymentsMode={config.payments_mode}
            minDonationPaise={config.min_donation_paise}
            maxDonationPaise={config.max_donation_paise}
          />
        </div>
      </div>
    </div>
  );
}
