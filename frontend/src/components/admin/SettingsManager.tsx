"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Lock, Save, ShieldCheck } from "lucide-react";

interface BrandSetting {
  name: string;
  tagline: string;
  supportEmail: string;
}

interface ComplianceSetting {
  domesticOnly: boolean;
  enabledCurrencies: string[];
  fcraAuthorized: boolean;
  internationalDonationsEnabled: boolean;
  legalEntityName: string;
  legalRegistrationNumber: string;
  livePaymentsEnabled: boolean;
  taxExemptionClaimEnabled: boolean;
  taxExemptionLabel: string;
}

interface AdvertisingSetting {
  globalEnabled: boolean;
  globalKillSwitch: boolean;
  requireConsent: boolean;
}

interface RawSettingRow {
  key: string;
  value: Record<string, unknown>;
}

/**
 * Clean human-friendly Settings workspace — zero raw JSON dumps.
 * Preserves server-side reauth requirement for every change.
 */
export function SettingsManager() {
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [brand, setBrand] = useState<BrandSetting>({
    name: "The Fighter Project",
    tagline: "Built for fighters. Powered by people.",
    supportEmail: "",
  });
  const [compliance, setCompliance] = useState<ComplianceSetting>({
    domesticOnly: true,
    enabledCurrencies: ["INR"],
    fcraAuthorized: false,
    internationalDonationsEnabled: false,
    legalEntityName: "",
    legalRegistrationNumber: "",
    livePaymentsEnabled: false,
    taxExemptionClaimEnabled: false,
    taxExemptionLabel: "",
  });
  const [ads, setAds] = useState<AdvertisingSetting>({
    globalEnabled: false,
    globalKillSwitch: true,
    requireConsent: true,
  });

  // Inline reauth prompt if backend returns 403 reauth_required
  const [pendingSave, setPendingSave] = useState<{ key: string; value: Record<string, unknown> } | null>(null);
  const [reauthPassword, setReauthPassword] = useState("");
  const [reauthBusy, setReauthBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/bff/admin/settings", { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (cancelled) return;
        if (!r.ok) {
          setError(data?.message || "You do not have permission to edit platform settings.");
          return;
        }
        if (Array.isArray(data)) {
          for (const row of data as RawSettingRow[]) {
            const v = row.value || {};
            if (row.key === "brand") {
              setBrand({
                name: String(v.name ?? "The Fighter Project"),
                tagline: String(v.tagline ?? "Built for fighters. Powered by people."),
                supportEmail: String(v.supportEmail ?? ""),
              });
            } else if (row.key === "compliance") {
              setCompliance({
                domesticOnly: Boolean(v.domesticOnly ?? true),
                enabledCurrencies: Array.isArray(v.enabledCurrencies) ? v.enabledCurrencies.map(String) : ["INR"],
                fcraAuthorized: Boolean(v.fcraAuthorized ?? false),
                internationalDonationsEnabled: Boolean(v.internationalDonationsEnabled ?? false),
                legalEntityName: String(v.legalEntityName ?? ""),
                legalRegistrationNumber: String(v.legalRegistrationNumber ?? ""),
                livePaymentsEnabled: Boolean(v.livePaymentsEnabled ?? false),
                taxExemptionClaimEnabled: Boolean(v.taxExemptionClaimEnabled ?? false),
                taxExemptionLabel: String(v.taxExemptionLabel ?? ""),
              });
            } else if (row.key === "advertising") {
              setAds({
                globalEnabled: Boolean(v.globalEnabled ?? false),
                globalKillSwitch: Boolean(v.globalKillSwitch ?? true),
                requireConsent: Boolean(v.requireConsent ?? true),
              });
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) setError("Could not load settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveSetting(key: string, value: Record<string, unknown>) {
    setSavingKey(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/bff/admin/settings/${key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 && data?.error === "reauth_required") {
        setPendingSave({ key, value });
        setError("Please confirm your password below to save this change.");
        return;
      }
      if (!res.ok) {
        setError(data?.message || `Could not save ${key} (${res.status}).`);
        return;
      }
      setPendingSave(null);
      setNotice("Settings saved cleanly.");
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSavingKey(null);
    }
  }

  async function handleReauth(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingSave) return;
    setReauthBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bff/auth/reauth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: reauthPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "Incorrect password.");
        return;
      }
      setReauthPassword("");
      await saveSetting(pendingSave.key, pendingSave.value);
    } catch {
      setError("Network error during password check.");
    } finally {
      setReauthBusy(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-[#AEAEB2]">Loading settings...</p>;
  }

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 p-4 text-xs text-[#FF857D]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-2xl border border-[#6EE7B7]/25 bg-[#D7F0DC]/10 p-4 text-xs text-[#D7F0DC]">
          <CheckCircle2 className="h-4 w-4 text-[#6EE7B7]" aria-hidden="true" />
          {notice}
        </div>
      )}

      {pendingSave && (
        <form
          onSubmit={handleReauth}
          className="rounded-[24px] border border-[#FF453A]/30 bg-[#FF453A]/10 p-5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF857D]">
            <Lock className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
            Confirm password to update settings
          </div>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <input
              type="password"
              required
              autoComplete="current-password"
              value={reauthPassword}
              onChange={(e) => setReauthPassword(e.target.value)}
              placeholder="Current admin password"
              className="ios-bubble-input h-11 min-w-[200px] flex-1 rounded-xl px-3.5 text-sm"
            />
            <button
              type="submit"
              disabled={reauthBusy}
              className="h-11 rounded-full bg-[#FF453A] px-5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {reauthBusy ? "Checking..." : "Confirm & Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingSave(null);
                setReauthPassword("");
              }}
              className="h-11 rounded-full border border-white/[0.15] px-4 text-xs text-[#C7C7CC]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Brand Settings */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void saveSetting("brand", {
            name: brand.name.trim(),
            tagline: brand.tagline.trim(),
            supportEmail: brand.supportEmail.trim(),
          });
        }}
        className="rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-5 sm:p-6"
      >
        <h2 className="text-base font-semibold text-[#F5F5F7]">Brand Identity</h2>
        <p className="mt-0.5 text-xs text-[#8E8E93]">Shown in navbar, footer, metadata, and receipts.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#C7C7CC]">
            Website Name
            <input
              type="text"
              required
              value={brand.name}
              onChange={(e) => setBrand((b) => ({ ...b, name: e.target.value }))}
              className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#C7C7CC]">
            Public Contact Email
            <input
              type="email"
              value={brand.supportEmail}
              onChange={(e) => setBrand((b) => ({ ...b, supportEmail: e.target.value }))}
              placeholder="Leave empty until real inbox is ready"
              className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#C7C7CC] sm:col-span-2">
            Tagline
            <input
              type="text"
              required
              value={brand.tagline}
              onChange={(e) => setBrand((b) => ({ ...b, tagline: e.target.value }))}
              className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </label>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={savingKey === "brand"}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] hover:bg-white disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {savingKey === "brand" ? "Saving..." : "Save Brand"}
          </button>
        </div>
      </form>

      {/* Legal & Launch Gates */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void saveSetting("compliance", { ...compliance });
        }}
        className="rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-5 sm:p-6"
      >
        <h2 className="text-base font-semibold text-[#F5F5F7]">Legal &amp; Registration</h2>
        <p className="mt-0.5 text-xs text-[#8E8E93]">
          Keep registration and tax labels blank until official approvals are confirmed.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#C7C7CC]">
            Legal Entity Name
            <input
              type="text"
              value={compliance.legalEntityName}
              onChange={(e) => setCompliance((c) => ({ ...c, legalEntityName: e.target.value }))}
              placeholder="Optional"
              className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-[#C7C7CC]">
            Registration Number
            <input
              type="text"
              value={compliance.legalRegistrationNumber}
              onChange={(e) => setCompliance((c) => ({ ...c, legalRegistrationNumber: e.target.value }))}
              placeholder="Optional"
              className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </label>
        </div>
        <div className="mt-4 space-y-2.5 text-xs text-[#F5F5F7]">
          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <span>Currency &amp; region</span>
            <span className="font-semibold text-[#C7C7CC]">India · INR only</span>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <span>Payment mode (controlled by server env)</span>
            <span className="font-semibold text-[#FF857D]">
              {compliance.livePaymentsEnabled ? "Live" : "Sandbox"}
            </span>
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={savingKey === "compliance"}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] hover:bg-white disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {savingKey === "compliance" ? "Saving..." : "Save Legal Details"}
          </button>
        </div>
      </form>

      {/* Advertising Safety Switch */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void saveSetting("advertising", { ...ads });
        }}
        className="rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-5 sm:p-6"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#F5F5F7]">Ads Safety Switch</h2>
        </div>
        <p className="mt-0.5 text-xs text-[#8E8E93]">
          Ads never appear on checkout, login, account, tracking, or admin pages.
        </p>
        <div className="mt-4 space-y-3 text-xs text-[#F5F5F7]">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <span>Global kill switch (keeps all ads OFF)</span>
            <input
              type="checkbox"
              checked={ads.globalKillSwitch}
              onChange={(e) => setAds((a) => ({ ...a, globalKillSwitch: e.target.checked }))}
              className="h-4 w-4 accent-[#FF453A]"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <span>Enable approved ads on public content pages</span>
            <input
              type="checkbox"
              checked={ads.globalEnabled}
              onChange={(e) => setAds((a) => ({ ...a, globalEnabled: e.target.checked }))}
              className="h-4 w-4 accent-[#6EE7B7]"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <span>Require visitor consent before loading ads</span>
            <input
              type="checkbox"
              checked={ads.requireConsent}
              onChange={(e) => setAds((a) => ({ ...a, requireConsent: e.target.checked }))}
              className="h-4 w-4 accent-[#6EE7B7]"
            />
          </label>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={savingKey === "advertising"}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] hover:bg-white disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {savingKey === "advertising" ? "Saving..." : "Save Ads Switch"}
          </button>
        </div>
      </form>

      {/* Locked Core Support Rules */}
      <div className="rounded-[24px] border border-white/[0.08] bg-white/[0.02] p-5 text-xs text-[#AEAEB2] sm:p-6">
        <h2 className="text-sm font-semibold text-[#F5F5F7]">Locked Support Rules</h2>
        <ul className="mt-2.5 space-y-1.5">
          <li>• Platform commission: <strong className="text-[#F5F5F7]">0%</strong></li>
          <li>• Direct cash transfers to fighters: <strong className="text-[#F5F5F7]">Disabled</strong></li>
          <li>• Unfulfilled balance policy: <strong className="text-[#F5F5F7]">Refund or supporter-consented reallocation</strong></li>
        </ul>
      </div>
    </div>
  );
}
