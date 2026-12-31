"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { formatInr } from "@/lib/format";

interface DonateFormProps {
  initialCampaignId: string;
  initialAmountPaise: number;
  livePaymentsEnabled: boolean;
  paymentsMode: string;
  minDonationPaise: number;
  maxDonationPaise: number;
}

const PRESET_INR = [500, 1000, 2500, 5000];

export function DonateForm({
  initialCampaignId,
  initialAmountPaise,
  livePaymentsEnabled,
  paymentsMode,
  minDonationPaise,
  maxDonationPaise,
}: DonateFormProps) {
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const [amountRupees, setAmountRupees] = useState(
    initialAmountPaise > 0 ? String(Math.round(initialAmountPaise / 100)) : "1000",
  );
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [note, setNote] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<{
    donation_id: string;
    reference_code: string;
    provider_order_id: string;
    mode: string;
    amount_paise: number;
    guest_exchange_token: string | null;
  } | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const rupeesNum = Number(amountRupees);
    if (!Number.isFinite(rupeesNum) || rupeesNum <= 0) {
      setError("Please enter a valid support amount in INR.");
      return;
    }
    const paise = Math.round(rupeesNum * 100);
    if (paise < minDonationPaise || paise > maxDonationPaise) {
      setError(`Amount must be between ${formatInr(minDonationPaise)} and ${formatInr(maxDonationPaise)}.`);
      return;
    }
    if (!campaignId.trim()) {
      setError("Please choose a verified fighter campaign first.");
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey = `web_${crypto.randomUUID()}`;
      const res = await fetch("/api/bff/donations/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaign_id: campaignId.trim(),
          donor_name: donorName.trim(),
          donor_email: donorEmail.trim(),
          donor_country: "IN",
          currency: "INR",
          amount_paise: paise,
          is_anonymous_public: isAnonymous,
          terms_accepted: termsAccepted,
          privacy_accepted: privacyAccepted,
          idempotency_key: idempotencyKey,
          note_to_team: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Could not create your support order.");
        return;
      }
      setOrder(data);
    } catch {
      setError("Could not reach the checkout service. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSandboxConfirm() {
    if (!order) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/bff/donations/${order.donation_id}/sandbox-confirm`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Sandbox verification failed.");
        return;
      }
      setConfirmed(true);
      if (order.guest_exchange_token) {
        await fetch("/api/bff/guest/exchange", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: order.guest_exchange_token }),
        });
      }
    } catch {
      setError("Failed verifying sandbox payment.");
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmed && order) {
    return (
      <div className="rounded-[32px] liquid-glass p-8 sm:p-10">
        <CheckCircle2 className="h-10 w-10 text-[#FF453A]" aria-hidden="true" />
        <h2 className="mt-4 text-3xl font-bold text-[#F5F5F7]">Support recorded ({order.mode})</h2>
        <p className="mt-3 text-sm text-[#AEAEB2]">
          Reference: <strong className="text-[#F5F5F7]">{order.reference_code}</strong> · Amount:{" "}
          <strong className="text-[#F5F5F7]">{formatInr(order.amount_paise)}</strong>
        </p>
        <p className="mt-2 text-xs text-[#8E8E93]">
          Verified by The Fighter Project server. {order.mode === "sandbox" ? "No real funds were charged." : ""}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/track" className="inline-flex h-11 items-center rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808]">
            View tracking &amp; receipt
          </Link>
          <Link href="/fighters" className="inline-flex h-11 items-center rounded-full border border-white/[0.14] px-6 text-sm font-medium text-[#F5F5F7]">
            Back to fighters
          </Link>
        </div>
      </div>
    );
  }

  if (order) {
    return (
      <div className="rounded-[32px] liquid-glass p-8 sm:p-10">
        <h2 className="text-2xl font-bold text-[#F5F5F7]">Order reserved — {order.reference_code}</h2>
        <p className="mt-2 text-sm text-[#AEAEB2]">
          Order reference: <code className="rounded bg-white/10 px-2 py-0.5 text-[#F5F5F7]">{order.provider_order_id}</code> ·{" "}
          <strong className="text-[#F5F5F7]">{formatInr(order.amount_paise)}</strong> INR.
        </p>
        {!livePaymentsEnabled ? (
          <div className="mt-6 rounded-[24px] border border-[#FF453A]/30 bg-[#FF453A]/10 p-5">
            <p className="text-xs font-semibold text-[#FF857D]">
              Sandbox mode — real payments are currently disabled.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#AEAEB2]">
              Confirming below runs a signed test confirmation without charging any card or bank account.
            </p>
            <button
              type="button"
              onClick={handleSandboxConfirm}
              disabled={submitting}
              className="mt-4 h-11 rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808] disabled:opacity-50"
            >
              {submitting ? "Verifying..." : "Confirm test support"}
            </button>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[#AEAEB2]">
            Live payment checkout opens once merchant onboarding is complete.
          </p>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-[#FF857D]">{error}</p>}
      </div>
    );
  }

  return (
    <form onSubmit={handleCheckout} className="liquid-glass space-y-6 rounded-[32px] p-5 sm:p-10" noValidate>
      {!livePaymentsEnabled && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#FF453A]/25 bg-[#FF453A]/10 p-4 text-xs text-[#AEAEB2]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FF453A]" aria-hidden="true" />
          <div>
            <strong className="text-[#F5F5F7]">Payment mode: {paymentsMode.toUpperCase()} (India · INR only).</strong>{" "}
            Real payments remain disabled until legal registration and payment-provider onboarding
            are finished. No card details are collected here.
          </div>
        </div>
      )}

      <div>
        <label htmlFor="campaignId" className="block text-xs font-medium text-[#AEAEB2]">
          Equipment campaign ID
        </label>
        <input
          id="campaignId"
          type="text"
          required
          value={campaignId}
          onChange={(e) => setCampaignId(e.target.value)}
          placeholder="Choose campaign ID"
          className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-sm"
        />
      </div>

      <div>
        <span className="block text-xs font-medium text-[#AEAEB2]">Contribution amount (INR)</span>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PRESET_INR.map((val) => {
            const active = Number(amountRupees) === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => setAmountRupees(String(val))}
                className={`h-11 rounded-full text-xs font-semibold transition-all ${
                  active
                    ? "bg-[#F5F5F7] text-[#080808]"
                    : "border border-white/[0.10] bg-white/[0.05] text-[#F5F5F7] hover:bg-white/[0.10]"
                }`}
              >
                ₹{val.toLocaleString("en-IN")}
              </button>
            );
          })}
        </div>
        <input
          type="number"
          min={Math.ceil(minDonationPaise / 100)}
          max={Math.floor(maxDonationPaise / 100)}
          step="1"
          required
          aria-label="Custom INR amount"
          value={amountRupees}
          onChange={(e) => setAmountRupees(e.target.value)}
          className="ios-bubble-input mt-3 h-12 w-full rounded-2xl px-4 text-base font-semibold"
        />
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#1C1C1E] px-4 py-3 text-xs text-[#AEAEB2]">
          <span>Platform commission</span>
          <strong className="text-[#F5F5F7]">0% (₹0)</strong>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-medium text-[#AEAEB2]">
          Full name
          <input type="text" required value={donorName} onChange={(e) => setDonorName(e.target.value)} className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-sm font-normal" />
        </label>
        <label className="block text-xs font-medium text-[#AEAEB2]">
          Email (for receipt &amp; tracking)
          <input type="email" required value={donorEmail} onChange={(e) => setDonorEmail(e.target.value)} className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-sm font-normal" />
        </label>
      </div>

      <label className="block text-xs font-medium text-[#AEAEB2]">
        Optional note for our team
        <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="ios-bubble-input mt-2 w-full rounded-2xl p-4 text-sm font-normal" />
      </label>

      <div className="space-y-3 border-t border-white/[0.10] pt-5 text-xs text-[#AEAEB2]">
        <label className="flex items-start gap-2.5">
          <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="mt-0.5 accent-[#FF453A]" />
          <span>Keep my name anonymous in any public acknowledgment summaries.</span>
        </label>
        <label className="flex items-start gap-2.5">
          <input type="checkbox" required checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} className="mt-0.5 accent-[#FF453A]" />
          <span>
            I accept the <Link href="/policies/donation-policy" className="font-medium text-[#F5F5F7] underline">Donation Policy</Link> and confirm I am supporting from India in INR.
          </span>
        </label>
        <label className="flex items-start gap-2.5">
          <input type="checkbox" required checked={privacyAccepted} onChange={(e) => setPrivacyAccepted(e.target.checked)} className="mt-0.5 accent-[#FF453A]" />
          <span>
            I accept the <Link href="/policies/privacy-policy" className="font-medium text-[#F5F5F7] underline">Privacy Policy</Link>.
          </span>
        </label>
      </div>

      {error && <p role="alert" className="text-sm font-medium text-[#FF857D]">{error}</p>}

      <button
        type="submit"
        disabled={submitting || !termsAccepted || !privacyAccepted}
        className="h-12 w-full rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
      >
        {submitting ? "Reserving balance..." : "Continue to checkout"}
      </button>
    </form>
  );
}
