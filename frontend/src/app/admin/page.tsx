"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, Search, ShieldCheck, X } from "lucide-react";
import { AnnouncementsManager } from "@/components/admin/AnnouncementsManager";
import { FighterOnboardingForm } from "@/components/admin/FighterOnboardingForm";
import { formatDateIn, formatInr } from "@/lib/format";

type AdminSection =
  | "overview"
  | "fighters"
  | "campaigns"
  | "announcements"
  | "donations"
  | "ledger"
  | "refunds"
  | "reconciliation"
  | "vendors"
  | "ads"
  | "audit"
  | "security"
  | "settings";

const SIDEBAR_ITEMS: Array<{ key: AdminSection; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "fighters", label: "Fighters" },
  { key: "campaigns", label: "Campaigns" },
  { key: "announcements", label: "Announcements" },
  { key: "donations", label: "Support Records" },
  { key: "ledger", label: "Financial Ledger" },
  { key: "refunds", label: "Refunds" },
  { key: "reconciliation", label: "Reconciliation" },
  { key: "vendors", label: "Vendors & POs" },
  { key: "ads", label: "Advertisements" },
  { key: "audit", label: "Audit Logs" },
  { key: "security", label: "Security Events" },
  { key: "settings", label: "Settings" },
];

/**
 * Clean Apple-inspired white operational Admin Console with red accents.
 * Zero cinematic imagery, zero decorative animations, zero advertisements.
 */
export default function AdminConsolePage() {
  const [section, setSection] = useState<AdminSection>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [filterText, setFilterText] = useState("");
  const [authState, setAuthState] = useState<"loading" | "unauth" | "mfa_needed" | "ready">("loading");
  const [roles, setRoles] = useState<string[]>([]);
  const [payload, setPayload] = useState<Record<string, unknown> | Array<Record<string, unknown>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/bff/auth/me", { cache: "no-store" })
      .then(async (r) => {
        if (cancelled) return;
        if (!r.ok) {
          setAuthState("unauth");
          return;
        }
        const me = await r.json();
        if (!me.is_staff) {
          setAuthState("unauth");
          return;
        }
        setRoles(me.roles || []);
        if (!me.mfa_verified) {
          setAuthState("mfa_needed");
          return;
        }
        setAuthState("ready");
      })
      .catch(() => {
        if (!cancelled) setAuthState("unauth");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (authState !== "ready" || section === "announcements") return;
    let cancelled = false;
    const endpointMap: Record<Exclude<AdminSection, "announcements">, string> = {
      overview: "/api/bff/admin/overview",
      fighters: "/api/bff/admin/fighters",
      campaigns: "/api/bff/admin/campaigns",
      donations: "/api/bff/admin/donations",
      ledger: "/api/bff/admin/ledger/accounts",
      refunds: "/api/bff/admin/refunds",
      reconciliation: "/api/bff/admin/reconciliation",
      vendors: "/api/bff/admin/vendors",
      ads: "/api/bff/admin/ads",
      audit: "/api/bff/admin/audit-logs",
      security: "/api/bff/admin/security-events",
      settings: "/api/bff/admin/settings",
    };

    fetch(endpointMap[section], { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (cancelled) return;
        if (!r.ok) {
          setPayload(null);
          setError(data?.message || `Access denied (${r.status})`);
          return;
        }
        setError(null);
        setPayload(data);
      })
      .catch(() => {
        if (!cancelled) {
          setPayload(null);
          setError("Failed loading section data.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authState, section, refreshTick]);

  if (authState === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050505] p-10 text-sm text-[#AEAEB2]">
        <span className="inline-flex items-center gap-2.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF453A]" aria-hidden="true" />
          Verifying staff authorization...
        </span>
      </div>
    );
  }

  if (authState === "unauth" || authState === "mfa_needed") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050505] px-5 text-[#F5F5F7]">
        <div className="liquid-glass w-full max-w-md rounded-[32px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FF453A]/30 bg-[#FF453A]/12">
            <ShieldCheck className="h-6 w-6 text-[#FF453A]" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#F5F5F7] sm:text-3xl">
            {authState === "mfa_needed" ? "MFA Verification Required" : "Authorized Staff Only"}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#AEAEB2]">
            Administrative access requires an authorized staff role and a verified TOTP MFA session.
          </p>
          <div className="mt-7 flex flex-col gap-2.5">
            <Link href="/login" className="inline-flex h-12 items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.98]">
              Sign In With MFA
            </Link>
            <Link href="/" className="pt-1 text-xs font-medium text-[#AEAEB2] hover:text-[#F5F5F7]">
              Return to Public Site
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rows = Array.isArray(payload)
    ? payload.filter((r) =>
        !filterText.trim()
          ? true
          : JSON.stringify(r).toLowerCase().includes(filterText.trim().toLowerCase()),
      )
    : [];

  return (
    <div className="flex min-h-screen flex-col bg-[#050505] text-[#F5F5F7]">
      {/* Subtle atmospheric top glow echoing public canvas — zero ads */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[340px] bg-[radial-gradient(60%_100%_at_50%_0%,rgba(200,16,46,0.14),transparent_72%)]"
      />

      {/* Compact Liquid Glass Top Navigation */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/[0.08] bg-[#080808]/80 px-4 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => setSidebarOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#F5F5F7] transition-colors hover:bg-white/[0.12]"
          >
            {sidebarOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
          <span className="h-2.5 w-2.5 rounded-full bg-[#FF453A]" aria-hidden="true" />
          <span className="text-sm font-semibold tracking-tight text-[#F5F5F7]">
            The Fighter Project
          </span>
          <span className="hidden text-xs text-[#8E8E93] sm:inline">/ Console</span>
          <span className="hidden rounded-full border border-white/[0.12] bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#C7C7CC] md:inline">
            {roles.join(", ")}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className="relative hidden items-center sm:flex">
            <span className="sr-only">Filter table rows</span>
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#8E8E93]" aria-hidden="true" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search records..."
              className="ios-bubble-input h-9 w-56 rounded-full pl-9 pr-3 text-xs"
            />
          </label>
          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-full border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-white/[0.12]"
          >
            Public Site
          </Link>
        </div>
      </header>

      <div className="relative z-10 flex flex-1 flex-col md:flex-row">
        {sidebarOpen && (
          <aside className="w-full shrink-0 border-b border-white/[0.08] bg-[#080808]/65 p-3 backdrop-blur-xl md:w-60 md:border-b-0 md:border-r md:p-4">
            <nav aria-label="Admin sections" className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:space-y-1 md:overflow-visible md:pb-0">
              {SIDEBAR_ITEMS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSection(item.key)}
                  className={`flex shrink-0 items-center rounded-full px-3.5 py-2 text-left text-xs font-medium transition-all duration-200 md:w-full md:rounded-2xl ${
                    section === item.key
                      ? "bg-[#F5F5F7] text-[#080808] shadow-sm"
                      : "text-[#AEAEB2] hover:bg-white/[0.07] hover:text-[#F5F5F7]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
            {section === "ledger" && (
              <a
                href="/api/bff/admin/reports/ledger.csv"
                className="mt-4 block rounded-full border border-white/[0.16] bg-white/[0.06] px-3 py-2 text-center text-xs font-semibold text-[#F5F5F7] transition-colors hover:bg-white/[0.12]"
              >
                Export Ledger CSV
              </a>
            )}
          </aside>
        )}

        <div key={section} className="nav-sheet-enter flex-1 p-5 lg:p-9">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#FF453A]">
                Operations Workspace
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#F5F5F7] sm:text-3xl">
                {SIDEBAR_ITEMS.find((i) => i.key === section)?.label}
              </h1>
            </div>
            <span className="rounded-full border border-white/[0.10] bg-white/[0.04] px-3 py-1 text-[10px] font-medium uppercase tracking-[0.1em] text-[#AEAEB2]">
              Ad-Free · Dual-Control Enforced
            </span>
          </div>

          {error && section !== "announcements" && (
            <div role="alert" className="mb-5 rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 p-4 text-sm text-[#FF857D]">
              {error}
            </div>
          )}

          {section === "fighters" && (
            <FighterOnboardingForm onCreated={() => setRefreshTick((t) => t + 1)} />
          )}

          {section === "announcements" && <AnnouncementsManager />}

          {section === "overview" && payload && !Array.isArray(payload) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { l: "Verified Support", v: formatInr(Number(payload.verified_donations_paise || 0)) },
                { l: "Active Campaigns", v: String(payload.active_campaigns ?? 0) },
                { l: "Pending Purchases", v: String(payload.pending_purchases ?? 0) },
                { l: "Completed Deliveries", v: String(payload.completed_deliveries ?? 0) },
                { l: "Refund Obligations", v: formatInr(Number(payload.refund_obligations_paise || 0)) },
                { l: "Reconciliation Issues", v: String(payload.open_reconciliation_issues ?? 0) },
                { l: "Draft Fighters", v: String(payload.draft_fighters ?? 0) },
                { l: "Ad Revenue (Operating)", v: formatInr(Number(payload.ad_revenue_received_paise || 0)) },
              ].map((k) => (
                <div key={k.l} className="liquid-glass liquid-glass-interactive rounded-[28px] p-6 transition-transform duration-300 hover:-translate-y-0.5">
                  <div className="text-2xl font-semibold tabular-nums text-[#F5F5F7] sm:text-3xl">{k.v}</div>
                  <div className="mt-1.5 text-xs text-[#AEAEB2]">{k.l}</div>
                </div>
              ))}
            </div>
          )}

          {section !== "overview" && section !== "announcements" && payload && (
            <div className="liquid-glass overflow-x-auto rounded-[28px]">
              {Array.isArray(payload) ? (
                rows.length === 0 ? (
                  <p className="p-8 text-sm text-[#AEAEB2]">No matching records found.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.10] bg-white/[0.04] text-[11px] font-medium uppercase tracking-[0.06em] text-[#AEAEB2]">
                      <tr>
                        {Object.keys(rows[0] ?? {}).slice(0, 7).map((k) => (
                          <th key={k} className="px-5 py-3.5">{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {rows.map((row, idx) => (
                        <tr key={String(row.id ?? idx)} className="transition-colors hover:bg-white/[0.04]">
                          {Object.entries(row).slice(0, 7).map(([k, v]) => (
                            <td key={k} className="px-5 py-3.5 text-[#F5F5F7]">
                              {k.endsWith("_paise") && typeof v === "number"
                                ? formatInr(v)
                                : k.endsWith("_at") && typeof v === "string"
                                  ? formatDateIn(v)
                                  : typeof v === "object"
                                    ? JSON.stringify(v)
                                    : String(v ?? "—")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : (
                <pre className="whitespace-pre-wrap p-6 font-mono text-xs text-[#C7C7CC]">
                  {JSON.stringify(payload, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
