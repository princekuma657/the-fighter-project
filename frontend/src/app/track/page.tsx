"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDateIn, formatInr } from "@/lib/format";

interface GuestTrackingPayload {
  donation: {
    id: string;
    reference_code: string;
    amount_paise: number;
    currency: string;
    status: string;
    created_at: string;
  };
  campaign: {
    title: string;
    state: string;
    goal_paise: number;
    verified_raised_paise: number;
    fighter_slug: string;
    fighter_name: string;
  };
  receipt: {
    receipt_number: string;
    is_tax_receipt: boolean;
    snapshot: Record<string, unknown>;
  } | null;
  updates: Array<{ title: string; body: string; published_at: string | null }>;
}

export default function TrackPage() {
  const [data, setData] = useState<GuestTrackingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tokenInput, setTokenInput] = useState("");
  const [email, setEmail] = useState("");
  const [refCode, setRefCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/bff/guest/tracking", { cache: "no-store" });
      setData(res.ok ? await res.json() : null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/bff/guest/tracking", { cache: "no-store" })
      .then(async (r) => {
        if (!cancelled) setData(r.ok ? await r.json() : null);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleExchange(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch("/api/bff/guest/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: tokenInput.trim() }),
    });
    if (!res.ok) {
      setMessage("That tracking link or code is invalid or expired.");
      return;
    }
    setTokenInput("");
    await refresh();
  }

  async function handleRecover(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/bff/guest/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), reference_code: refCode.trim() }),
    });
    const out = await res.json();
    setMessage(out?.message || "If a matching support record exists, a new link has been queued.");
  }

  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-3xl px-4 sm:px-8">
        <p className="text-xs font-medium text-[#FF453A]">Private &amp; ad-free</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-5xl">
          Track support.
        </h1>

        {loading ? (
          <div className="mt-8 h-32 animate-pulse rounded-[28px] bg-[#111113]" />
        ) : data ? (
          <div className="mt-8 space-y-6 rounded-[32px] border border-white/[0.10] bg-[#111113] p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.10] pb-5">
              <div>
                <div className="text-xs text-[#8E8E93]">Reference</div>
                <div className="mt-1 text-2xl font-bold text-[#F5F5F7]">{data.donation.reference_code}</div>
              </div>
              <span className="rounded-full bg-[#FF453A] px-3.5 py-1 text-xs font-semibold text-white">
                {data.donation.status}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-[#8E8E93]">Contribution</div>
                <div className="mt-1 text-xl font-bold text-[#F5F5F7]">{formatInr(data.donation.amount_paise)} INR</div>
                <div className="text-xs text-[#8E8E93]">{formatDateIn(data.donation.created_at)}</div>
              </div>
              <div>
                <div className="text-xs text-[#8E8E93]">Campaign</div>
                <Link href={`/fighters/${data.campaign.fighter_slug}`} className="mt-1 block font-semibold text-[#F5F5F7] hover:text-[#FF453A]">
                  {data.campaign.fighter_name} — {data.campaign.title}
                </Link>
                <div className="text-xs text-[#8E8E93]">
                  {data.campaign.state} · {formatInr(data.campaign.verified_raised_paise)} / {formatInr(data.campaign.goal_paise)}
                </div>
              </div>
            </div>

            {data.receipt && (
              <div className="border-t border-white/[0.10] pt-5">
                <h2 className="text-lg font-bold text-[#F5F5F7]">Acknowledgment receipt</h2>
                <p className="mt-1 text-sm text-[#AEAEB2]">
                  Receipt No: <strong className="text-[#F5F5F7]">{data.receipt.receipt_number}</strong>
                </p>
                <p className="mt-1 text-xs text-[#8E8E93]">
                  {data.receipt.is_tax_receipt
                    ? "Tax-eligible receipt."
                    : "Ordinary support acknowledgment — not a tax-deduction certificate until approvals are confirmed."}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <form onSubmit={handleExchange} className="liquid-glass space-y-4 rounded-[28px] p-6 sm:p-7">
              <h2 className="text-xl font-bold text-[#F5F5F7]">Open with tracking code</h2>
              <p className="text-xs text-[#AEAEB2]">
                Your private code unlocks only this single support record in a secure browser session.
              </p>
              <input type="password" required value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="Paste tracking code" className="ios-bubble-input h-12 w-full rounded-2xl px-4 text-sm" />
              <button type="submit" className="h-11 w-full rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808]">
                View support
              </button>
            </form>

            <form onSubmit={handleRecover} className="liquid-glass space-y-4 rounded-[28px] p-6 sm:p-7">
              <h2 className="text-xl font-bold text-[#F5F5F7]">Need a new link?</h2>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Donor email" className="ios-bubble-input h-12 w-full rounded-2xl px-4 text-sm" />
              <input type="text" required value={refCode} onChange={(e) => setRefCode(e.target.value)} placeholder="Reference code (DON-...)" className="ios-bubble-input h-12 w-full rounded-2xl px-4 text-sm" />
              <button type="submit" className="h-11 w-full rounded-full border border-white/[0.16] bg-white/[0.06] text-sm font-semibold text-[#F5F5F7]">
                Send recovery link
              </button>
            </form>
          </div>
        )}

        {message && <p className="mt-4 text-sm text-[#AEAEB2]">{message}</p>}
      </div>
    </div>
  );
}
