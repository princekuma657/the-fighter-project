"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, Search, ShieldCheck, X } from "lucide-react";
import { formatDateIn, formatInr } from "@/lib/format";

type AdminSection =
  | "overview"
  | "fighters"
  | "campaigns"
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
  { key: "donations", label: "Donations" },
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
    if (authState !== "ready") return;
    let cancelled = false;
    const endpointMap: Record<AdminSection, string> = {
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
  }, [authState, section]);

  if (authState === "loading") {
    return <div className="p-10 text-sm text-[#777777]">Verifying staff authorization...</div>;
  }

  if (authState === "unauth" || authState === "mfa_needed") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F3EE] px-5">
        <div className="w-full max-w-md rounded-[28px] bg-[#FFFFFF] p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF0F0]">
            <ShieldCheck className="h-6 w-6 text-[#C8102E]" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-extrabold uppercase text-[#0B0B0B]">
            {authState === "mfa_needed" ? "MFA Verification Required" : "Authorized Staff Only"}
          </h1>
          <p className="mt-2 text-sm text-[#777777]">
            Administrative access requires an authorized staff role and a verified TOTP MFA session.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link href="/login" className="inline-flex h-11 items-center justify-center rounded-full bg-[#0B0B0B] text-xs font-bold uppercase tracking-[0.1em] text-white hover:bg-[#C8102E]">
              Sign In With MFA
            </Link>
            <Link href="/" className="text-xs font-medium text-[#777777] hover:text-[#0B0B0B]">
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
    <div className="flex min-h-screen flex-col bg-[#F5F3EE] text-[#0B0B0B]">
      {/* Compact Top Navigation */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/10 bg-[#FFFFFF] px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => setSidebarOpen((v) => !v)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/5"
          >
            {sidebarOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
          <span className="h-4 w-1 rounded-full bg-[#FF0808]" aria-hidden="true" />
          <span className="text-sm font-bold tracking-tight">Operations Console</span>
          <span className="hidden rounded-full bg-[#F5F3EE] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#777777] sm:inline">
            {roles.join(", ")}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className="relative hidden items-center sm:flex">
            <span className="sr-only">Filter table rows</span>
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#777777]" aria-hidden="true" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search records..."
              className="h-8 w-52 rounded-full bg-[#F5F3EE] pl-8 pr-3 text-xs text-[#0B0B0B] placeholder-[#777777]"
            />
          </label>
          <Link href="/" className="text-xs font-medium text-[#777777] hover:text-[#0B0B0B]">
            Public Site
          </Link>
        </div>
      </header>

      <div className="flex flex-1">
        {sidebarOpen && (
          <aside className="w-56 shrink-0 border-r border-black/10 bg-[#FFFFFF] p-3">
            <nav aria-label="Admin sections" className="space-y-0.5">
              {SIDEBAR_ITEMS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSection(item.key)}
                  className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                    section === item.key
                      ? "bg-[#C8102E] text-white"
                      : "text-[#4A4A4A] hover:bg-[#F5F3EE] hover:text-[#0B0B0B]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
            {section === "ledger" && (
              <a
                href="/api/bff/admin/reports/ledger.csv"
                className="mt-4 block rounded-lg border border-black/15 px-3 py-2 text-center text-xs font-semibold text-[#0B0B0B] hover:border-[#C8102E]"
              >
                Export Ledger CSV
              </a>
            )}
          </aside>
        )}

        <div className="flex-1 p-5 lg:p-8">
          <div className="mb-5 flex items-center justify-between">
            <h1 className="text-2xl font-bold tracking-tight text-[#0B0B0B]">
              {SIDEBAR_ITEMS.find((i) => i.key === section)?.label}
            </h1>
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#777777]">
              Ad-Free · Dual-Control Enforced
            </span>
          </div>

          {error && (
            <div role="alert" className="mb-5 rounded-xl border border-[#C8102E]/30 bg-[#FFF5F5] p-4 text-sm text-[#C8102E]">
              {error}
            </div>
          )}

          {section === "overview" && payload && !Array.isArray(payload) && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                { l: "Verified Donations", v: formatInr(Number(payload.verified_donations_paise || 0)) },
                { l: "Active Campaigns", v: String(payload.active_campaigns ?? 0) },
                { l: "Pending Purchases", v: String(payload.pending_purchases ?? 0) },
                { l: "Completed Deliveries", v: String(payload.completed_deliveries ?? 0) },
                { l: "Refund Obligations", v: formatInr(Number(payload.refund_obligations_paise || 0)) },
                { l: "Reconciliation Issues", v: String(payload.open_reconciliation_issues ?? 0) },
                { l: "Draft Fighters", v: String(payload.draft_fighters ?? 0) },
                { l: "Ad Revenue (Operating)", v: formatInr(Number(payload.ad_revenue_received_paise || 0)) },
              ].map((k) => (
                <div key={k.l} className="rounded-2xl border border-black/[0.06] bg-[#FFFFFF] p-5">
                  <div className="text-2xl font-bold text-[#0B0B0B]">{k.v}</div>
                  <div className="mt-1 text-xs text-[#777777]">{k.l}</div>
                </div>
              ))}
            </div>
          )}

          {section !== "overview" && payload && (
            <div className="overflow-x-auto rounded-2xl border border-black/[0.06] bg-[#FFFFFF]">
              {Array.isArray(payload) ? (
                rows.length === 0 ? (
                  <p className="p-8 text-sm text-[#777777]">No matching records found.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-black/10 bg-[#F5F3EE] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#777777]">
                      <tr>
                        {Object.keys(rows[0] ?? {}).slice(0, 7).map((k) => (
                          <th key={k} className="px-4 py-3">{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {rows.map((row, idx) => (
                        <tr key={String(row.id ?? idx)} className="hover:bg-[#F5F3EE]/50">
                          {Object.entries(row).slice(0, 7).map(([k, v]) => (
                            <td key={k} className="px-4 py-3 text-[#0B0B0B]">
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
                <pre className="whitespace-pre-wrap p-6 text-xs text-[#0B0B0B]">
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
