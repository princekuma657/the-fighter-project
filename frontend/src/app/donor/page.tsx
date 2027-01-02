"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, ShieldCheck } from "lucide-react";
import { formatDateIn, formatInr } from "@/lib/format";

interface DonorUser {
  id: string;
  email: string;
  full_name: string;
  is_staff: boolean;
  roles: string[];
}

interface DonorDonation {
  id: string;
  reference_code: string;
  amount_paise: number;
  currency: string;
  status: string;
  created_at: string;
  campaign_title: string;
  campaign_state: string;
  fighter_slug: string;
  fighter_name: string;
  goal_paise: number;
  verified_raised_paise: number;
  receipt_number: string | null;
}

interface SessionItem {
  id: string;
  is_current: boolean;
  ip_address: string | null;
  last_seen_at: string;
  expires_at: string;
}

export default function DonorDashboardPage() {
  const [user, setUser] = useState<DonorUser | null>(null);
  const [donations, setDonations] = useState<DonorDonation[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileName, setProfileName] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const [dRes, sRes] = await Promise.all([
      fetch("/api/bff/donor/donations", { cache: "no-store" }),
      fetch("/api/bff/donor/sessions", { cache: "no-store" }),
    ]);
    if (dRes.ok) setDonations(await dRes.json());
    if (sRes.ok) setSessions(await sRes.json());
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const meRes = await fetch("/api/bff/auth/me", { cache: "no-store" });
        if (cancelled) return;
        if (!meRes.ok) {
          setUser(null);
          return;
        }
        const me: DonorUser = await meRes.json();
        if (cancelled) return;
        setUser(me);
        setProfileName(me.full_name);

        const [dRes, sRes] = await Promise.all([
          fetch("/api/bff/donor/donations", { cache: "no-store" }),
          fetch("/api/bff/donor/sessions", { cache: "no-store" }),
        ]);
        if (cancelled) return;
        if (dRes.ok) setDonations(await dRes.json());
        if (sRes.ok) setSessions(await sRes.json());
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/bff/auth/logout", { method: "POST" });
    setUser(null);
  }

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/bff/donor/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: profileName.trim() }),
    });
    setMessage(res.ok ? "Profile updated." : "Could not update profile.");
  }

  async function revokeSession(id: string) {
    await fetch(`/api/bff/donor/sessions/${id}`, { method: "DELETE" });
    await refresh();
  }

  async function requestDelete() {
    const res = await fetch("/api/bff/donor/account/delete-request", { method: "POST" });
    const data = await res.json();
    setMessage(data?.note || "Deletion request recorded.");
  }

  if (loading) {
    return (
      <div className="bg-[#080808] px-5 pb-24 pt-32">
        <div className="mx-auto h-32 max-w-4xl animate-pulse rounded-[28px] bg-[#111113]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-[#050505] px-4 pb-28 pt-28 text-center text-[#F5F5F7] sm:pt-32">
        <div className="liquid-glass mx-auto max-w-lg rounded-[32px] p-8 sm:p-10">
          <p className="text-xs font-medium text-[#FF453A]">Private account</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F5F5F7] sm:text-4xl">
            Your corner.
          </h1>
          <p className="mt-3 text-sm text-[#AEAEB2]">
            Sign in to view your support history, receipts, and active devices. Supported as a guest? Use your
            private tracking code.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/login" className="inline-flex h-11 items-center rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808]">
              Sign in
            </Link>
            <Link href="/track" className="inline-flex h-11 items-center rounded-full border border-white/[0.14] bg-white/[0.06] px-6 text-sm font-medium text-[#F5F5F7]">
              Track support
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-[1160px] space-y-10 px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.10] pb-6">
          <div>
            <p className="text-xs font-medium text-[#FF453A]">Supporter account · Ad-free</p>
            <h1 className="mt-1 text-4xl font-bold tracking-tight text-[#F5F5F7]">{user.full_name}</h1>
            <p className="text-xs text-[#8E8E93]">{user.email}</p>
          </div>
          <div className="flex items-center gap-2.5">
            {user.is_staff && (
              <Link href="/admin" className="inline-flex h-10 items-center gap-2 rounded-full bg-[#F5F5F7] px-4 text-xs font-semibold text-[#080808]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Admin console
              </Link>
            )}
            <button type="button" onClick={handleLogout} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.06] px-4 text-xs font-medium text-[#F5F5F7] hover:bg-white/[0.12]">
              <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>

        <section>
          <h2 className="text-2xl font-bold text-[#F5F5F7]">Support history</h2>
          {donations.length > 0 ? (
            <div className="mt-4 overflow-x-auto rounded-[28px] border border-white/[0.10] bg-[#111113]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/[0.10] text-xs text-[#8E8E93]">
                  <tr>
                    <th className="px-5 py-3.5">Reference</th>
                    <th className="px-5 py-3.5">Fighter / gear</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {donations.map((d) => (
                    <tr key={d.id}>
                      <td className="px-5 py-4 font-mono text-xs text-[#F5F5F7]">{d.reference_code}</td>
                      <td className="px-5 py-4">
                        <Link href={`/fighters/${d.fighter_slug}`} className="font-semibold text-[#F5F5F7] hover:text-[#FF453A]">{d.fighter_name}</Link>
                        <div className="text-xs text-[#8E8E93]">{d.campaign_title} ({d.campaign_state})</div>
                      </td>
                      <td className="px-5 py-4 font-semibold tabular-nums">{formatInr(d.amount_paise)}</td>
                      <td className="px-5 py-4 text-xs">{d.status}</td>
                      <td className="px-5 py-4 text-xs text-[#AEAEB2]">{d.receipt_number || "Pending"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 rounded-[28px] border border-white/[0.10] bg-[#111113] p-7 text-sm text-[#AEAEB2]">
              No support contributions yet. <Link href="/fighters" className="font-semibold text-[#F5F5F7] underline">Explore fighters</Link>.
            </div>
          )}
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <form onSubmit={handleProfileSave} className="space-y-4 rounded-[28px] border border-white/[0.10] bg-[#111113] p-7">
            <h2 className="text-xl font-bold text-[#F5F5F7]">Account settings</h2>
            <label className="block text-xs font-medium text-[#AEAEB2]">
              Display name
              <input value={profileName} onChange={(e) => setProfileName(e.target.value)} className="ios-bubble-input mt-2 h-11 w-full rounded-2xl px-4 text-sm font-normal" />
            </label>
            <button type="submit" className="h-10 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808]">
              Save changes
            </button>
            <div className="border-t border-white/[0.10] pt-4">
              <button type="button" onClick={requestDelete} className="text-xs text-[#8E8E93] underline hover:text-[#F5F5F7]">
                Request account deletion (receipt records retained per law)
              </button>
            </div>
          </form>

          <div className="rounded-[28px] border border-white/[0.10] bg-[#111113] p-7">
            <h2 className="text-xl font-bold text-[#F5F5F7]">Active sessions</h2>
            <ul className="mt-4 space-y-2.5 text-xs">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between rounded-2xl bg-[#1C1C1E] p-3.5">
                  <div>
                    <div className="font-medium text-[#F5F5F7]">{s.is_current ? "Current device" : "Other device"}</div>
                    <div className="text-[#8E8E93]">Expires {formatDateIn(s.expires_at)}</div>
                  </div>
                  {!s.is_current && (
                    <button type="button" onClick={() => revokeSession(s.id)} className="rounded-full border border-white/[0.14] px-3 py-1 font-medium text-[#F5F5F7] hover:border-[#FF453A]">
                      Sign out
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {message && <p className="text-sm text-[#AEAEB2]">{message}</p>}
      </div>
    </div>
  );
}
