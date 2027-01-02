"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, RotateCcw, Save, ShieldAlert, Trash2, X } from "lucide-react";

const DRAFT_STORAGE_KEY = "tfp_admin_fighter_draft_v1";

const BOXING_CATEGORIES = [
  "Youth",
  "Junior",
  "Elite",
  "Women",
  "Para-Boxing",
  "Amateur",
] as const;

const INDIA_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

interface PublicDraftFields {
  display_name: string;
  slug: string;
  slugManuallyEdited: boolean;
  public_state: string;
  public_city: string;
  boxing_category: string;
  weight_class: string;
  stance: string;
  short_story: string;
  full_story: string;
  is_minor: boolean;
  is_featured: boolean;
}

interface StoredDraft extends PublicDraftFields {
  savedAt: string;
}

interface PrivateFields {
  private_full_legal_name: string;
  private_address: string;
  private_phone: string;
  private_coach_contact: string;
  private_birth_year: string;
}

const EMPTY_PUBLIC: PublicDraftFields = {
  display_name: "",
  slug: "",
  slugManuallyEdited: false,
  public_state: "",
  public_city: "",
  boxing_category: "Youth",
  weight_class: "",
  stance: "",
  short_story: "",
  full_story: "",
  is_minor: false,
  is_featured: false,
};

const EMPTY_PRIVATE: PrivateFields = {
  private_full_legal_name: "",
  private_address: "",
  private_phone: "",
  private_coach_contact: "",
  private_birth_year: "",
};

function slugifyName(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function hasAnyPublicContent(d: PublicDraftFields): boolean {
  return Boolean(
    d.display_name.trim() ||
      d.slug.trim() ||
      d.public_state.trim() ||
      d.public_city.trim() ||
      d.weight_class.trim() ||
      d.stance.trim() ||
      d.short_story.trim() ||
      d.full_story.trim() ||
      d.is_minor ||
      d.is_featured,
  );
}

function formatClock(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(dt);
}

function readStoredDraft(): StoredDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (!parsed || typeof parsed !== "object") return null;
    const draft: StoredDraft = {
      display_name: typeof parsed.display_name === "string" ? parsed.display_name : "",
      slug: typeof parsed.slug === "string" ? parsed.slug : "",
      slugManuallyEdited: Boolean(parsed.slugManuallyEdited),
      public_state: typeof parsed.public_state === "string" ? parsed.public_state : "",
      public_city: typeof parsed.public_city === "string" ? parsed.public_city : "",
      boxing_category:
        typeof parsed.boxing_category === "string" &&
        (BOXING_CATEGORIES as readonly string[]).includes(parsed.boxing_category)
          ? parsed.boxing_category
          : "Youth",
      weight_class: typeof parsed.weight_class === "string" ? parsed.weight_class : "",
      stance: typeof parsed.stance === "string" ? parsed.stance : "",
      short_story: typeof parsed.short_story === "string" ? parsed.short_story.slice(0, 500) : "",
      full_story: typeof parsed.full_story === "string" ? parsed.full_story : "",
      is_minor: Boolean(parsed.is_minor),
      is_featured: Boolean(parsed.is_featured),
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    };
    return hasAnyPublicContent(draft) ? draft : null;
  } catch {
    return null;
  }
}

export function FighterOnboardingForm({
  onCreated,
}: {
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pub, setPub] = useState<PublicDraftFields>(EMPTY_PUBLIC);
  const [priv, setPriv] = useState<PrivateFields>(EMPTY_PRIVATE);
  const [savedDraftPrompt, setSavedDraftPrompt] = useState<StoredDraft | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const loadedDraftCheck = useRef(false);

  useEffect(() => {
    if (loadedDraftCheck.current) return;
    loadedDraftCheck.current = true;
    const timer = window.setTimeout(() => {
      const found = readStoredDraft();
      if (found) {
        setSavedDraftPrompt(found);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const hasUnsavedPrivate = useMemo(
    () =>
      Object.values(priv).some((val) => val.trim().length > 0),
    [priv],
  );

  // Warn only if sensitive non-persisted fields are typed and window is closing
  useEffect(() => {
    if (!open || !hasUnsavedPrivate) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [open, hasUnsavedPrivate]);

  // Debounced auto-save for non-sensitive public fields ONLY
  useEffect(() => {
    if (!open || savedDraftPrompt) return;
    if (!hasAnyPublicContent(pub)) return;
    const timer = window.setTimeout(() => {
      try {
        const nowIso = new Date().toISOString();
        const snapshot: StoredDraft = { ...pub, savedAt: nowIso };
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
        setLastSavedAt(nowIso);
      } catch {
        // Ignore storage quota or private-mode failures gracefully
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [open, pub, savedDraftPrompt]);

  function saveNow() {
    if (!hasAnyPublicContent(pub)) return;
    try {
      const nowIso = new Date().toISOString();
      const snapshot: StoredDraft = { ...pub, savedAt: nowIso };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
      setLastSavedAt(nowIso);
    } catch {
      setError("Browser storage is unavailable, so local draft saving could not run.");
    }
  }

  function resumeDraft() {
    if (!savedDraftPrompt) return;
    const { savedAt, ...fields } = savedDraftPrompt;
    setPub(fields);
    setLastSavedAt(savedAt);
    setSavedDraftPrompt(null);
    setOpen(true);
    setError(null);
    setSuccess(null);
  }

  function discardDraft() {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSavedDraftPrompt(null);
    setLastSavedAt(null);
    setPub(EMPTY_PUBLIC);
    setPriv(EMPTY_PRIVATE);
    setError(null);
  }

  function updateDisplayName(val: string) {
    setPub((prev) => ({
      ...prev,
      display_name: val,
      slug: prev.slugManuallyEdited ? prev.slug : slugifyName(val),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedSlug = pub.slug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)) {
      setError("Slug must contain lowercase letters, digits, and single hyphens only.");
      return;
    }
    if (pub.short_story.length > 500) {
      setError("Short story must not exceed 500 characters.");
      return;
    }

    let birthYear: number | undefined;
    if (priv.private_birth_year.trim()) {
      const parsed = Number.parseInt(priv.private_birth_year.trim(), 10);
      if (!Number.isFinite(parsed) || parsed < 1950 || parsed > new Date().getFullYear()) {
        setError("Birth year must be a valid 4-digit year.");
        return;
      }
      birthYear = parsed;
    }

    const payload: Record<string, unknown> = {
      slug: trimmedSlug,
      display_name: pub.display_name.trim(),
      public_state: pub.public_state.trim(),
      public_city: pub.public_city.trim(),
      boxing_category: pub.boxing_category,
      short_story: pub.short_story.trim(),
      full_story: pub.full_story.trim(),
      is_minor: pub.is_minor,
      is_featured: pub.is_featured,
    };
    if (pub.weight_class.trim()) payload.weight_class = pub.weight_class.trim();
    if (pub.stance.trim()) payload.stance = pub.stance.trim();
    if (priv.private_full_legal_name.trim()) {
      payload.private_full_legal_name = priv.private_full_legal_name.trim();
    }
    if (priv.private_address.trim()) payload.private_address = priv.private_address.trim();
    if (priv.private_phone.trim()) payload.private_phone = priv.private_phone.trim();
    if (priv.private_coach_contact.trim()) {
      payload.private_coach_contact = priv.private_coach_contact.trim();
    }
    if (birthYear !== undefined) payload.private_birth_year = birthYear;

    setSubmitting(true);
    try {
      const res = await fetch("/api/bff/admin/fighters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || `Could not create fighter (${res.status}).`);
        return;
      }
      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setSavedDraftPrompt(null);
      setLastSavedAt(null);
      setPub(EMPTY_PUBLIC);
      setPriv(EMPTY_PRIVATE);
      setSuccess(`Draft fighter created: ${data.slug} (status: ${data.status}). Complete consent and verification before publishing.`);
      setOpen(false);
      onCreated();
    } catch {
      setError("Network error while saving fighter. Your public draft remains auto-saved locally.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mb-6 space-y-3">
      {savedDraftPrompt && (
        <div
          role="status"
          className="liquid-glass flex flex-col justify-between gap-3 rounded-[24px] border-[#FF453A]/30 p-4 sm:flex-row sm:items-center"
        >
          <div className="text-xs text-[#F5F5F7]">
            <p className="font-semibold">
              Unsaved fighter draft recovered
              {savedDraftPrompt.display_name ? `: "${savedDraftPrompt.display_name}"` : ""}
            </p>
            <p className="mt-0.5 text-[#AEAEB2]">
              Auto-saved locally at {formatClock(savedDraftPrompt.savedAt)}. Only non-sensitive public fields are restored.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={resumeDraft}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3.5 text-xs font-semibold text-[#080808] hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Resume draft
            </button>
            <button
              type="button"
              onClick={discardDraft}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.16] px-3 text-xs font-medium text-[#C7C7CC] hover:bg-white/[0.08]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Discard
            </button>
          </div>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-[24px] border border-[#6EE7B7]/25 bg-[#D7F0DC]/10 p-4 text-xs text-[#D7F0DC]"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6EE7B7]" aria-hidden="true" />
            <span>{success}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            aria-label="Dismiss success message"
            className="text-[#D7F0DC] hover:opacity-75"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97]"
        >
          {open ? "Hide Onboarding Form" : "+ Add Draft Fighter"}
          {!open && savedDraftPrompt && (
            <span className="rounded-full bg-[#FF453A] px-2 py-0.5 text-[10px] font-bold text-white">Draft saved</span>
          )}
        </button>

        {open && (
          <div className="flex items-center gap-3 text-[11px] text-[#AEAEB2]">
            <span>
              {lastSavedAt
                ? `Draft auto-saved locally at ${formatClock(lastSavedAt)}`
                : "Auto-save ready (public fields only)"}
            </span>
            <button
              type="button"
              onClick={saveNow}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-white/[0.14] bg-white/[0.05] px-3 text-[11px] font-medium text-[#F5F5F7] hover:bg-white/[0.10]"
            >
              <Save className="h-3 w-3" aria-hidden="true" />
              Save draft
            </button>
          </div>
        )}
      </div>

      {open && (
        <form
          onSubmit={handleSubmit}
          className="liquid-glass nav-sheet-enter rounded-[28px] p-5 sm:p-7"
        >
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.10] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F7]">Fighter Onboarding (Draft)</h2>
              <p className="mt-0.5 text-xs text-[#AEAEB2]">
                New profiles start as drafts and are never publicly visible until consent and verification are completed.
              </p>
            </div>
            <button
              type="button"
              onClick={discardDraft}
              className="text-xs font-medium text-[#FF857D] hover:underline"
            >
              Clear form &amp; draft
            </button>
          </div>

          <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-white/[0.10] bg-white/[0.04] p-3.5 text-[11px] text-[#C7C7CC]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FF453A]" aria-hidden="true" />
            <span>
              Only non-sensitive public draft fields auto-save in this browser so accidental tab closes do not lose progress. Private guardian, address, phone, and coach fields are never stored locally.
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="f-display-name" className="block text-xs font-medium text-[#C7C7CC]">
                Display Name *
              </label>
              <input
                id="f-display-name"
                type="text"
                required
                value={pub.display_name}
                onChange={(e) => updateDisplayName(e.target.value)}
                placeholder="Public athlete name"
                className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
              />
            </div>

            <div>
              <label htmlFor="f-slug" className="block text-xs font-medium text-[#C7C7CC]">
                Public URL Slug *
              </label>
              <input
                id="f-slug"
                type="text"
                required
                value={pub.slug}
                onChange={(e) =>
                  setPub((prev) => ({
                    ...prev,
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                    slugManuallyEdited: true,
                  }))
                }
                placeholder="public-fighter-slug"
                className="ios-bubble-input mt-1.5 h-10 w-full rounded-xl px-3 font-mono text-xs"
              />
            </div>

            <div>
              <label htmlFor="f-city" className="block text-xs font-medium text-[#C7C7CC]">
                Public City / District *
              </label>
              <input
                id="f-city"
                type="text"
                required
                value={pub.public_city}
                onChange={(e) => setPub((prev) => ({ ...prev, public_city: e.target.value }))}
                placeholder="e.g. Hisar"
                className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
              />
            </div>

            <div>
              <label htmlFor="f-state" className="block text-xs font-medium text-[#C7C7CC]">
                State / UT *
              </label>
              <select
                id="f-state"
                required
                value={pub.public_state}
                onChange={(e) => setPub((prev) => ({ ...prev, public_state: e.target.value }))}
                className="ios-bubble-input mt-1.5 h-10 w-full rounded-xl bg-[#141416] px-3 text-xs"
              >
                <option value="" className="bg-[#141416]">Select state...</option>
                {INDIA_STATES.map((st) => (
                  <option key={st} value={st} className="bg-[#141416]">
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-category" className="block text-xs font-medium text-[#C7C7CC]">
                Boxing Category *
              </label>
              <select
                id="f-category"
                required
                value={pub.boxing_category}
                onChange={(e) => setPub((prev) => ({ ...prev, boxing_category: e.target.value }))}
                className="ios-bubble-input mt-1.5 h-10 w-full rounded-xl bg-[#141416] px-3 text-xs"
              >
                {BOXING_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-[#141416]">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="f-weight" className="block text-xs font-medium text-[#C7C7CC]">
                  Weight Class
                </label>
                <input
                  id="f-weight"
                  type="text"
                  value={pub.weight_class}
                  onChange={(e) => setPub((prev) => ({ ...prev, weight_class: e.target.value }))}
                  placeholder="e.g. 57 kg"
                  className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
                />
              </div>
              <div>
                <label htmlFor="f-stance" className="block text-xs font-medium text-[#C7C7CC]">
                  Stance
                </label>
                <input
                  id="f-stance"
                  type="text"
                  value={pub.stance}
                  onChange={(e) => setPub((prev) => ({ ...prev, stance: e.target.value }))}
                  placeholder="Orthodox / Southpaw"
                  className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="f-short" className="text-xs font-medium text-[#C7C7CC]">
                  Short Story (Public Card Summary) *
                </label>
                <span className="text-[11px] text-[#8E8E93]">{pub.short_story.length}/500</span>
              </div>
              <textarea
                id="f-short"
                required
                maxLength={500}
                rows={2}
                value={pub.short_story}
                onChange={(e) => setPub((prev) => ({ ...prev, short_story: e.target.value }))}
                placeholder="Brief factual summary without private contact details..."
                className="ios-bubble-input mt-1.5 w-full rounded-xl p-3 text-xs"
              />
            </div>

            <div>
              <label htmlFor="f-full" className="block text-xs font-medium text-[#C7C7CC]">
                Full Story (Profile Biography) *
              </label>
              <textarea
                id="f-full"
                required
                rows={4}
                value={pub.full_story}
                onChange={(e) => setPub((prev) => ({ ...prev, full_story: e.target.value }))}
                placeholder="Verified athletic background, training context, and why equipment matters..."
                className="ios-bubble-input mt-1.5 w-full rounded-xl p-3 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-xs text-[#F5F5F7]">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={pub.is_minor}
                  onChange={(e) => setPub((prev) => ({ ...prev, is_minor: e.target.checked }))}
                  className="h-4 w-4 accent-[#FF453A]"
                />
                Minor athlete (guardian consent strictly required before publish)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={pub.is_featured}
                  onChange={(e) => setPub((prev) => ({ ...prev, is_featured: e.target.checked }))}
                  className="h-4 w-4 accent-[#FF453A]"
                />
                Feature on homepage once published
              </label>
            </div>
          </div>

          <div className="mt-6 border-t border-white/[0.10] pt-5">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#AEAEB2]">
              Private Records (Optional · Never auto-saved locally · Never shown publicly)
            </h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="f-priv-name" className="block text-xs font-medium text-[#AEAEB2]">
                  Full Legal Name
                </label>
                <input
                  id="f-priv-name"
                  type="text"
                  autoComplete="off"
                  value={priv.private_full_legal_name}
                  onChange={(e) => setPriv((p) => ({ ...p, private_full_legal_name: e.target.value }))}
                  className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
                />
              </div>
              <div>
                <label htmlFor="f-priv-phone" className="block text-xs font-medium text-[#AEAEB2]">
                  Phone Contact
                </label>
                <input
                  id="f-priv-phone"
                  type="text"
                  autoComplete="off"
                  value={priv.private_phone}
                  onChange={(e) => setPriv((p) => ({ ...p, private_phone: e.target.value }))}
                  className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
                />
              </div>
              <div>
                <label htmlFor="f-priv-year" className="block text-xs font-medium text-[#AEAEB2]">
                  Birth Year
                </label>
                <input
                  id="f-priv-year"
                  type="number"
                  min={1950}
                  max={new Date().getFullYear()}
                  value={priv.private_birth_year}
                  onChange={(e) => setPriv((p) => ({ ...p, private_birth_year: e.target.value }))}
                  className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
                />
              </div>
              <div>
                <label htmlFor="f-priv-coach" className="block text-xs font-medium text-[#AEAEB2]">
                  Coach Contact
                </label>
                <input
                  id="f-priv-coach"
                  type="text"
                  autoComplete="off"
                  value={priv.private_coach_contact}
                  onChange={(e) => setPriv((p) => ({ ...p, private_coach_contact: e.target.value }))}
                  className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="f-priv-addr" className="block text-xs font-medium text-[#AEAEB2]">
                  Private Address
                </label>
                <input
                  id="f-priv-addr"
                  type="text"
                  autoComplete="off"
                  value={priv.private_address}
                  onChange={(e) => setPriv((p) => ({ ...p, private_address: e.target.value }))}
                  className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
                />
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-[#FF453A]/30 bg-[#FF453A]/10 px-4 py-2.5 text-xs text-[#FF857D]">
              {error}
            </p>
          )}

          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-10 items-center rounded-full border border-white/[0.14] px-4 text-xs font-medium text-[#C7C7CC] hover:bg-white/[0.08]"
            >
              Close (keeps draft)
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 items-center rounded-full bg-[#F5F5F7] px-6 text-xs font-semibold text-[#080808] hover:bg-white disabled:opacity-50"
            >
              {submitting ? "Creating draft..." : "Save Draft Fighter"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
