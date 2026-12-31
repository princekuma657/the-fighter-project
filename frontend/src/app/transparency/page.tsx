import { formatInr } from "@/lib/format";
import { getPublicConfig, getTransparencyReport } from "@/server/api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transparency" };

export default async function TransparencyPage() {
  const [report, config] = await Promise.all([getTransparencyReport(), getPublicConfig()]);

  const lines = [
    { label: "Support received", value: report?.donations_received_paise, note: "Verified contributions earmarked for fighter equipment." },
    { label: "Spent on equipment", value: report?.equipment_expenditure_paise, note: "Approved vendor purchases for athlete gear." },
    { label: "Delivery & shipping", value: report?.delivery_expenditure_paise, note: "Logistics costs to deliver equipment to clubs." },
    { label: "Payment processing fees", value: report?.payment_processing_charges_paise, note: "Standard charges from the payment provider." },
    { label: "Refunds returned", value: report?.refunds_paise, note: "Support returned to contributors." },
    { label: "Restricted funds remaining", value: report?.remaining_restricted_funds_paise, note: "Reserved balance awaiting equipment purchase." },
    { label: "Advertising income (received)", value: report?.advertising_income_received_paise, note: "Separate operating revenue — never counted as fighter support." },
    { label: "Advertising income (pending)", value: report?.advertising_income_accrued_paise, note: "Estimated or awaiting payout — excluded from received income." },
    { label: "Operating expenses", value: report?.operating_expenses_paise, note: "Hosting, compliance, and essential running costs." },
  ];

  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-[1040px] px-4 sm:px-8">
        <p className="text-xs font-medium text-[#FF453A]">Ad-free public accounts</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-6xl">
          Financial transparency.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#AEAEB2] sm:text-base">
          Every figure comes straight from our permanent accounting records in Indian Rupees (INR).
          Platform commission is {config.platform_commission_percent}%.
        </p>

        <div className="liquid-glass mt-10 overflow-x-auto rounded-[28px] p-4 sm:p-6">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.10] text-xs font-medium text-[#8E8E93]">
              <tr>
                <th className="py-3 pr-4">Category</th>
                <th className="py-3 pr-4">What it covers</th>
                <th className="py-3 text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {lines.map((l) => (
                <tr key={l.label}>
                  <td className="py-4 pr-4 font-medium text-[#F5F5F7]">{l.label}</td>
                  <td className="py-4 pr-4 text-xs text-[#AEAEB2]">{l.note}</td>
                  <td className="py-4 text-right text-lg font-semibold tabular-nums text-[#F5F5F7]">
                    {l.value !== undefined ? formatInr(l.value) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="liquid-glass mt-6 rounded-[24px] p-6 text-xs leading-relaxed text-[#C7C7CC]">
          <strong className="text-[#F5F5F7]">Books balance check:</strong>{" "}
          {report
            ? `${report.ledger_balanced ? "Balanced" : "Review required"} (Debits ${formatInr(report.total_debits_paise)} vs Credits ${formatInr(report.total_credits_paise)}).`
            : "Live records are currently unavailable."}
          <br />
          <strong className="mt-2 inline-block text-[#F5F5F7]">Legal &amp; tax status:</strong>{" "}
          {config.tax_exemption_claim_enabled
            ? config.tax_exemption_label
            : "Tax-exemption eligibility (such as 80G) and international donation authorization (FCRA) are not claimed until official approvals are confirmed."}
        </div>
      </div>
    </div>
  );
}
