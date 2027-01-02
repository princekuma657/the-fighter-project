"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Home,
  Megaphone,
  Menu,
  MoreHorizontal,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { AnnouncementsManager } from "@/components/admin/AnnouncementsManager";
import { FighterOnboardingForm } from "@/components/admin/FighterOnboardingForm";
import { SettingsManager } from "@/components/admin/SettingsManager";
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
  { key: "announcements", label: "Announcements" },
  { key: "campaigns", label: "Campaigns" },
  { key: "donations", label: "Support Records" },
  { key: "ledger", label: "Financial Ledger" },
  { key: "refunds", label: "Refunds" },
  { key: "reconciliation", label: "Reconciliation" },
  { key: "vendors", label: "Vendors & POs" },
  { key: "ads", label: "Ads Config" },
  { key: "audit", label: "Activity Logs" },
  { key: "security", label: "Security Logs" },
  { key: "settings", label: "Settings" },
];

const MORE_MOBILE_ITEMS = SIDEBAR_ITEMS.filter(
  (i) => i.key !== "overview" && i.key !== "fighters" && i.key !== "announcements",
);

const LIVE_SECTIONS = new Set<AdminSection>([
  "overview",
  "fighters",
  "campaigns",
  "donations",
  "audit",
  "security",
]);

function formatActionLabel(action: string): string {
  const map: Record<string, string> = {
    "auth.login_success": "Sign in",
    "auth.login_failed": "Failed sign in",
    "auth.donor_registered": "Account created",
    "auth.mfa_enabled": "MFA activated",
    "auth.mfa_verified": "MFA verified",
    "fighter.created_draft": "Fighter draft created",
    "fighter.verification_recorded": "Fighter verification updated",
    "fighter.published": "Fighter published",
    "fighter.archived": "Fighter archived",
    "settings.updated": "Settings updated",
  };
  return map[action] || action.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateTimeIn(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function formatCellValue(k: string, v: unknown): string {
  if (k.endsWith("_paise") && typeof v === "number") return formatInr(v);
  if (k.endsWith("_at") && typeof v === "string") return formatDateIn(v);
  if (v !== null && typeof v === "object") return "Configured";
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

function humanLabel(key: string): string {
  return key
    .replace(/_paise$/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Mobile-first dark Liquid Glass Admin Console.
 * Features real-time polling, clean Settings UI (no raw JSON dumps),
 * clean human-readable Activity Logs, and one-tap Fighter Verify/Publish controls.
 */
export function AdminConsoleClient({ roles }: { roles: string[] }) {
  const [section, setSection] = useState<AdminSection>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [filterText, setFilterText] = useState("");
  const [payload, setPayload] = useState<Record<string, unknown> | Array<Record<string, unknown>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Inline fighter verification state
  const [verifyTarget, setVerifyTarget] = useState<Record<string, unknown> | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [guardianChecked, setGuardianChecked] = useState(false);
  const [verifyNotes, setVerifyNotes] = useState("");
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const canVerify = roles.includes("SUPER_ADMIN") || roles.includes("FIGHTER_VERIFIER");

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (section === "announcements" || section === "settings") return;
    let cancelled = false;
    const endpointMap: Record<Exclude<AdminSection, "announcements" | "settings">, string> = {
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
    };

    const startTimer = window.setTimeout(() => {
      if (!cancelled) setLoading(true);
    }, 0);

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
        setLastSyncedAt(
          new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(
            new Date(),
          ),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setPayload(null);
          setError("Could not reach backend service.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
    };
  }, [section, refreshTick]);

  // Real-time 10-second polling when Live is ON and tab is visible
  useEffect(() => {
    if (!liveEnabled || !LIVE_SECTIONS.has(section)) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        setRefreshTick((t) => t + 1);
      }
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [liveEnabled, section]);

  async function runFighterVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!verifyTarget) return;
    const id = String(verifyTarget.id);
    const isMinor = Boolean(verifyTarget.is_minor);
    setActionBusy(id);
    setError(null);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/bff/admin/fighters/${id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "approved",
          notes_redacted: verifyNotes.trim() || "Verified by authorized reviewer.",
          consent_verified: consentChecked,
          guardian_consent_verified: isMinor ? guardianChecked : true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "Verification failed.");
        return;
      }
      setVerifyTarget(null);
      setConsentChecked(false);
      setGuardianChecked(false);
      setVerifyNotes("");
      setActionNotice("Fighter verified and ready to publish.");
      triggerRefresh();
    } catch {
      setError("Network error while verifying fighter.");
    } finally {
      setActionBusy(null);
    }
  }

  async function runFighterSimpleAction(id: string, action: "publish" | "archive") {
    setActionBusy(id);
    setError(null);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/bff/admin/fighters/${id}/${action}`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || `Could not ${action} fighter.`);
        return;
      }
      setActionNotice(
        action === "publish"
          ? "Fighter is now LIVE on the public website."
          : "Fighter archived and removed from public listings.",
      );
      triggerRefresh();
    } catch {
      setError(`Network error during ${action}.`);
    } finally {
      setActionBusy(null);
    }
  }

  const rows = Array.isArray(payload)
    ? payload.filter((r) =>
        !filterText.trim()
          ? true
          : JSON.stringify(r).toLowerCase().includes(filterText.trim().toLowerCase()),
      )
    : [];

  const selectSection = (next: AdminSection) => {
    setSection(next);
    setError(null);
    setActionNotice(null);
    setVerifyTarget(null);
    setMobileMoreOpen(false);
  };

  const activeLabel = SIDEBAR_ITEMS.find((i) => i.key === section)?.label ?? "Overview";

  return (
    <div className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-[#050505] text-[#F5F5F7]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[260px] bg-[radial-gradient(60%_100%_at_50%_0%,rgba(200,16,46,0.12),transparent_72%)]"
      />

      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#080808]/90 px-4 backdrop-blur-xl sm:h-16 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => setSidebarOpen((v) => !v)}
            className="hidden h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#F5F5F7] hover:bg-white/[0.12] md:inline-flex"
          >
            {sidebarOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF453A]" aria-hidden="true" />
          <span className="truncate text-sm font-semibold tracking-tight text-[#F5F5F7]">Console</span>
          <span className="hidden rounded-full border border-white/[0.12] bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#C7C7CC] lg:inline">
            {roles.join(", ")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {LIVE_SECTIONS.has(section) && (
            <>
              <button
                type="button"
                onClick={() => setLiveEnabled((v) => !v)}
                className={`hidden h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors sm:inline-flex ${
                  liveEnabled
                    ? "border-[#6EE7B7]/30 bg-[#D7F0DC]/10 text-[#6EE7B7]"
                    : "border-white/[0.12] bg-white/[0.05] text-[#AEAEB2]"
                }`}
              >
                <Radio className={`h-3.5 w-3.5 ${liveEnabled ? "animate-pulse" : ""}`} aria-hidden="true" />
                {liveEnabled ? "Live" : "Paused"}
              </button>
              <button
                type="button"
                aria-label="Refresh now"
                onClick={triggerRefresh}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#F5F5F7] hover:bg-white/[0.12]"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              </button>
            </>
          )}

          <label className="relative hidden items-center md:flex">
            <span className="sr-only">Filter records</span>
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#8E8E93]" aria-hidden="true" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search..."
              className="ios-bubble-input h-9 w-48 rounded-full pl-9 pr-3 text-xs"
            />
          </label>

          <button
            type="button"
            aria-label="Toggle search"
            onClick={() => setMobileSearchOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-[#F5F5F7] md:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F5F5F7] hover:bg-white/[0.12]"
          >
            Site
          </Link>
        </div>
      </header>

      {mobileSearchOpen && (
        <div className="border-b border-white/[0.08] bg-[#080808] px-4 py-2.5 md:hidden">
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter visible records..."
            autoFocus
            className="ios-bubble-input h-10 w-full rounded-full px-4 text-sm"
          />
        </div>
      )}

      <div className="relative z-10 flex flex-1 pb-24 md:pb-0">
        {sidebarOpen && (
          <aside className="hidden w-60 shrink-0 border-r border-white/[0.08] bg-[#080808]/65 p-4 backdrop-blur-xl md:block">
            <nav aria-label="Admin sections" className="space-y-1">
              {SIDEBAR_ITEMS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectSection(item.key)}
                  className={`flex w-full items-center rounded-2xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                    section === item.key
                      ? "bg-[#F5F5F7] text-[#080808]"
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
                className="mt-4 block rounded-full border border-white/[0.16] bg-white/[0.06] px-3 py-2 text-center text-xs font-semibold text-[#F5F5F7] hover:bg-white/[0.12]"
              >
                Export Ledger CSV
              </a>
            )}
          </aside>
        )}

        <div key={section} className="w-full min-w-0 flex-1 p-4 sm:p-6 lg:p-9">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2 sm:mb-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#F5F5F7] sm:text-3xl">
                {activeLabel}
              </h1>
              {lastSyncedAt && LIVE_SECTIONS.has(section) && (
                <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                  Synced {lastSyncedAt} {liveEnabled ? "· Auto-updating" : ""}
                </p>
              )}
            </div>
            {section === "ledger" && (
              <a
                href="/api/bff/admin/reports/ledger.csv"
                className="inline-flex h-9 items-center rounded-full border border-white/[0.16] bg-white/[0.06] px-4 text-xs font-medium text-[#F5F5F7] md:hidden"
              >
                Export CSV
              </a>
            )}
          </div>

          {error && section !== "announcements" && section !== "settings" && (
            <div role="alert" className="mb-5 rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 p-4 text-sm text-[#FF857D]">
              {error}
            </div>
          )}

          {actionNotice && (
            <div role="status" className="mb-5 flex items-center gap-2 rounded-2xl border border-[#6EE7B7]/25 bg-[#D7F0DC]/10 p-4 text-xs text-[#D7F0DC]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#6EE7B7]" aria-hidden="true" />
              <span>{actionNotice}</span>
            </div>
          )}

          {section === "fighters" && (
            <FighterOnboardingForm onCreated={triggerRefresh} />
          )}

          {/* Inline Verify Modal / Card */}
          {section === "fighters" && verifyTarget && (
            <form
              onSubmit={runFighterVerify}
              className="mb-6 rounded-[24px] border border-[#FF453A]/30 bg-[#141416] p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F7]">
                    <ShieldCheck className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
                    Approve verification: {String(verifyTarget.display_name || "")}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#8E8E93]">
                    Confirm documented consent before approving this profile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="text-[#8E8E93] hover:text-white"
                  aria-label="Close verify box"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-xs text-[#F5F5F7]">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    required
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="h-4 w-4 accent-[#6EE7B7]"
                  />
                  Profile publication consent is verified
                </label>
                {Boolean(verifyTarget.is_minor) && (
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      required
                      checked={guardianChecked}
                      onChange={(e) => setGuardianChecked(e.target.checked)}
                      className="h-4 w-4 accent-[#6EE7B7]"
                    />
                    Explicit guardian consent is verified (minor athlete)
                  </label>
                )}
                <input
                  type="text"
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Short internal verification note (no private ID numbers)"
                  className="ios-bubble-input h-11 w-full rounded-xl px-3.5 text-xs"
                />
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="h-9 rounded-full border border-white/[0.14] px-4 text-xs text-[#C7C7CC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === String(verifyTarget.id)}
                  className="h-9 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808]"
                >
                  {actionBusy === String(verifyTarget.id) ? "Saving..." : "Approve & Verify"}
                </button>
              </div>
            </form>
          )}

          {section === "announcements" && <AnnouncementsManager />}
          {section === "settings" && <SettingsManager />}

          {section === "overview" && loading && !payload && (
            <p className="text-sm text-[#AEAEB2]">Loading summary...</p>
          )}

          {section === "overview" && payload && !Array.isArray(payload) && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {[
                { l: "Verified Support", v: formatInr(Number(payload.verified_donations_paise || 0)) },
                { l: "Active Campaigns", v: String(payload.active_campaigns ?? 0) },
                { l: "Draft Fighters", v: String(payload.draft_fighters ?? 0) },
                { l: "Deliveries", v: String(payload.completed_deliveries ?? 0) },
                { l: "Pending Purchases", v: String(payload.pending_purchases ?? 0) },
                { l: "Refunds", v: formatInr(Number(payload.refund_obligations_paise || 0)) },
                { l: "Recon Issues", v: String(payload.open_reconciliation_issues ?? 0) },
                { l: "Ad Income", v: formatInr(Number(payload.ad_revenue_received_paise || 0)) },
              ].map((k) => (
                <div key={k.l} className="rounded-[22px] border border-white/[0.08] bg-white/[0.035] p-4 sm:rounded-[26px] sm:p-6">
                  <div className="text-xl font-semibold tabular-nums text-[#F5F5F7] sm:text-3xl">{k.v}</div>
                  <div className="mt-1 text-xs text-[#AEAEB2]">{k.l}</div>
                </div>
              ))}
            </div>
          )}

          {/* Clean Activity & Security Logs (Zero raw JSON!) */}
          {(section === "audit" || section === "security") && Array.isArray(payload) && (
            rows.length === 0 ? (
              <div className="rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-6 text-sm text-[#AEAEB2]">
                No log events recorded yet.
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.07] rounded-[24px] border border-white/[0.08] bg-white/[0.03]">
                {rows.map((row, idx) => {
                  const isOk = String(row.result ?? "success") === "success";
                  const label = formatActionLabel(String(row.action ?? row.event_type ?? "Event"));
                  return (
                    <li
                      key={String(row.id ?? idx)}
                      className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-[#F5F5F7]">{label}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              isOk
                                ? "bg-[#D7F0DC]/15 text-[#6EE7B7]"
                                : "bg-[#FF453A]/15 text-[#FF857D]"
                            }`}
                          >
                            {String(row.result ?? row.severity ?? "info")}
                          </span>
                          {Boolean(row.actor_role) && (
                            <span className="rounded-full border border-white/[0.12] px-2 py-0.5 text-[10px] text-[#C7C7CC]">
                              {String(row.actor_role)}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#8E8E93]">
                          {humanLabel(String(row.resource_type ?? "system"))}
                          {row.ip_address ? ` · ${String(row.ip_address)}` : ""}
                        </p>
                      </div>
                      <time className="shrink-0 text-xs tabular-nums text-[#8E8E93]">
                        {formatDateTimeIn(String(row.created_at ?? ""))}
                      </time>
                    </li>
                  );
                })}
              </ul>
            )
          )}

          {/* Fighters clean list with one-tap Verify / Publish / Archive actions */}
          {section === "fighters" && Array.isArray(payload) && (
            rows.length === 0 ? (
              <div className="rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-6 text-sm text-[#AEAEB2]">
                No fighters added yet. Tap &ldquo;+ Add Draft Fighter&rdquo; above to list your first athlete.
              </div>
            ) : (
              <ul className="space-y-3">
                {rows.map((f) => {
                  const id = String(f.id);
                  const st = String(f.status ?? "draft");
                  return (
                    <li
                      key={id}
                      className="flex flex-col justify-between gap-4 rounded-[24px] border border-white/[0.08] bg-white/[0.035] p-4 sm:flex-row sm:items-center sm:p-5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-[#F5F5F7]">
                            {String(f.display_name ?? "—")}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                              st === "published"
                                ? "bg-[#D7F0DC]/15 text-[#6EE7B7]"
                                : st === "verified"
                                  ? "bg-white/[0.12] text-[#F5F5F7]"
                                  : "bg-[#FF453A]/15 text-[#FF857D]"
                            }`}
                          >
                            {st}
                          </span>
                          {Boolean(f.is_minor) && (
                            <span className="rounded-full border border-white/[0.12] px-2 py-0.5 text-[10px] text-[#AEAEB2]">
                              Minor
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#AEAEB2]">
                          {String(f.public_city ?? "")}, {String(f.public_state ?? "")} ·{" "}
                          {String(f.boxing_category ?? "")} · /{String(f.slug ?? "")}
                        </p>
                      </div>

                      {canVerify && (
                        <div className="flex flex-wrap items-center gap-2">
                          {st === "draft" && (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyTarget(f);
                                setConsentChecked(false);
                                setGuardianChecked(false);
                              }}
                              className="h-9 rounded-full bg-[#F5F5F7] px-4 text-xs font-semibold text-[#080808] hover:bg-white"
                            >
                              Verify
                            </button>
                          )}
                          {st === "verified" && (
                            <button
                              type="button"
                              disabled={actionBusy === id}
                              onClick={() => void runFighterSimpleAction(id, "publish")}
                              className="h-9 rounded-full bg-[#6EE7B7] px-4 text-xs font-semibold text-[#050505]"
                            >
                              Publish Live
                            </button>
                          )}
                          {st !== "archived" && (
                            <button
                              type="button"
                              disabled={actionBusy === id}
                              onClick={() => void runFighterSimpleAction(id, "archive")}
                              className="h-9 rounded-full border border-white/[0.14] px-3.5 text-xs text-[#C7C7CC] hover:bg-white/[0.08]"
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )
          )}

          {/* Remaining generic record sections */}
          {section !== "overview" &&
            section !== "announcements" &&
            section !== "settings" &&
            section !== "audit" &&
            section !== "security" &&
            section !== "fighters" &&
            payload &&
            (Array.isArray(payload) ? (
              rows.length === 0 ? (
                <div className="rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-6 text-sm text-[#AEAEB2]">
                  No records found yet.
                </div>
              ) : (
                <>
                  <div className="space-y-3 md:hidden">
                    {rows.map((row, idx) => (
                      <div
                        key={String(row.id ?? idx)}
                        className="rounded-[22px] border border-white/[0.08] bg-white/[0.035] p-4"
                      >
                        <dl className="divide-y divide-white/[0.06] text-xs">
                          {Object.entries(row).slice(0, 6).map(([k, v]) => (
                            <div key={k} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                              <dt className="shrink-0 text-[#8E8E93]">{humanLabel(k)}</dt>
                              <dd className="break-words text-right font-medium text-[#F5F5F7]">
                                {formatCellValue(k, v)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    ))}
                  </div>

                  <div className="hidden overflow-x-auto rounded-[24px] border border-white/[0.08] bg-white/[0.03] md:block">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/[0.08] bg-white/[0.03] text-[11px] font-medium uppercase tracking-[0.06em] text-[#AEAEB2]">
                        <tr>
                          {Object.keys(rows[0] ?? {}).slice(0, 7).map((k) => (
                            <th key={k} className="px-5 py-3.5">{humanLabel(k)}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {rows.map((row, idx) => (
                          <tr key={String(row.id ?? idx)} className="hover:bg-white/[0.04]">
                            {Object.entries(row).slice(0, 7).map(([k, v]) => (
                              <td key={k} className="px-5 py-3.5 text-[#F5F5F7]">
                                {formatCellValue(k, v)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(payload).map(([k, v]) => (
                  <div key={k} className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
                    <div className="text-[11px] text-[#8E8E93]">{humanLabel(k)}</div>
                    <div className="mt-1 text-sm font-medium text-[#F5F5F7]">{formatCellValue(k, v)}</div>
                  </div>
                ))}
              </div>
            ))}
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile admin navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-white/[0.10] bg-[#0B0B0D]/95 px-2 pt-2 backdrop-blur-xl safe-bottom md:hidden"
      >
        {[
          { key: "overview" as const, label: "Home", icon: Home },
          { key: "fighters" as const, label: "Fighters", icon: Users },
          { key: "announcements" as const, label: "Updates", icon: Megaphone },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.key && !mobileMoreOpen;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => selectSection(tab.key)}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium transition-colors ${
                active ? "text-[#F5F5F7]" : "text-[#8E8E93]"
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? "text-[#FF453A]" : ""}`} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium transition-colors ${
            mobileMoreOpen || MORE_MOBILE_ITEMS.some((i) => i.key === section)
              ? "text-[#F5F5F7]"
              : "text-[#8E8E93]"
          }`}
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" Drawer */}
      {mobileMoreOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            onClick={() => setMobileMoreOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            aria-hidden="true"
          />
          <div className="absolute inset-x-3 bottom-3 max-h-[75svh] overflow-y-auto rounded-[28px] border border-white/[0.12] bg-[#141416] p-4 safe-bottom">
            <div className="mb-3 flex items-center justify-between px-2">
              <span className="text-sm font-semibold text-[#F5F5F7]">All sections</span>
              <button
                type="button"
                aria-label="Close sections menu"
                onClick={() => setMobileMoreOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-[#F5F5F7]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MORE_MOBILE_ITEMS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectSection(item.key)}
                  className={`flex min-h-[46px] items-center rounded-2xl px-3.5 text-left text-xs font-medium ${
                    section === item.key
                      ? "bg-[#F5F5F7] text-[#080808]"
                      : "border border-white/[0.08] bg-white/[0.04] text-[#F5F5F7]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
