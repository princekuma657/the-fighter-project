"use client";

import { useEffect, useState } from "react";
import { Lock, Pin, Plus, Trash2 } from "lucide-react";
import { formatDateIn } from "@/lib/format";
import type { AnnouncementCategory, AnnouncementItem } from "@/lib/types";

const CATEGORIES: AnnouncementCategory[] = [
  "Announcement",
  "Equipment Drive",
  "Delivery Update",
  "Safety Notice",
  "Platform",
];

function makeAnnouncementId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `ann-${Date.now()}-${rand}`;
}

export function AnnouncementsManager() {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<AnnouncementCategory>("Announcement");
  const [isPinned, setIsPinned] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Re-authentication state when backend responds 403 reauth_required
  const [pendingList, setPendingList] = useState<AnnouncementItem[] | null>(null);
  const [reauthPassword, setReauthPassword] = useState("");
  const [reauthBusy, setReauthBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/bff/announcements", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setItems(Array.isArray(data) ? data : []);
        } else {
          setItems([]);
        }
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function persistList(nextList: AnnouncementItem[]): Promise<boolean> {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/bff/admin/settings/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: nextList }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 && data?.error === "reauth_required") {
        setPendingList(nextList);
        setError("Please confirm your password below to save this sensitive platform update.");
        return false;
      }
      if (!res.ok) {
        if (res.status === 404 || (res.status === 400 && /unknown setting/i.test(String(data?.message || "")))) {
          setError("Render backend needs one manual deploy to enable announcements (Render dashboard → Manual Deploy → Deploy latest commit).");
        } else {
          setError(data?.message || `Failed saving announcements (${res.status}).`);
        }
        return false;
      }
      setItems(nextList);
      setPendingList(null);
      setNotice("Announcements saved. The right-edge green note and /announcements page now reflect this update.");
      return true;
    } catch {
      setError("Network error while saving announcements.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    const b = body.trim();
    if (!t || !b) {
      setError("Title and message body are required.");
      return;
    }
    if (t.includes("<") || t.includes(">") || b.includes("<") || b.includes(">")) {
      setError("Plain text only — angle brackets (< or >) are not permitted.");
      return;
    }
    const newItem: AnnouncementItem = {
      id: makeAnnouncementId(),
      title: t,
      body: b,
      category,
      is_pinned: isPinned,
      published_at: new Date().toISOString(),
    };
    const nextList = [newItem, ...items].slice(0, 50).sort((a, bItem) => {
      if (a.is_pinned !== bItem.is_pinned) return a.is_pinned ? -1 : 1;
      return Date.parse(bItem.published_at) - Date.parse(a.published_at);
    });
    const ok = await persistList(nextList);
    if (ok) {
      setTitle("");
      setBody("");
      setCategory("Announcement");
      setIsPinned(true);
    }
  }

  async function togglePin(id: string) {
    const nextList = items
      .map((item) => (item.id === id ? { ...item, is_pinned: !item.is_pinned } : item))
      .sort((a, bItem) => {
        if (a.is_pinned !== bItem.is_pinned) return a.is_pinned ? -1 : 1;
        return Date.parse(bItem.published_at) - Date.parse(a.published_at);
      });
    await persistList(nextList);
  }

  async function removeItem(id: string) {
    const nextList = items.filter((item) => item.id !== id);
    await persistList(nextList);
  }

  async function handleReauth(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingList) return;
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
        setError(data?.message || "Password confirmation failed.");
        return;
      }
      setReauthPassword("");
      const saved = await persistList(pendingList);
      if (saved) {
        setTitle("");
        setBody("");
      }
    } catch {
      setError("Network error during password confirmation.");
    } finally {
      setReauthBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handlePublish}
        className="liquid-glass rounded-[28px] p-5 sm:p-7"
      >
        <h2 className="text-base font-semibold text-[#F5F5F7]">Publish Public Announcement</h2>
        <p className="mt-0.5 text-xs text-[#AEAEB2]">
          Published updates appear inside the green sticky-note tab on public pages and on{" "}
          <span className="font-mono text-[#F5F5F7]">/announcements</span>. Plain text only.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ann-title" className="block text-xs font-medium text-[#C7C7CC]">
              Headline *
            </label>
            <input
              id="ann-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Haryana gloves dispatch update"
              className="ios-bubble-input mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm sm:h-10 sm:text-xs"
            />
          </div>

          <div>
            <label htmlFor="ann-category" className="block text-xs font-medium text-[#C7C7CC]">
              Category
            </label>
            <select
              id="ann-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
              className="ios-bubble-input mt-1.5 h-10 w-full rounded-xl bg-[#141416] px-3 text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="bg-[#141416]">
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between">
            <label htmlFor="ann-body" className="text-xs font-medium text-[#C7C7CC]">
              Announcement Message *
            </label>
            <span className="text-[11px] text-[#8E8E93]">{body.length}/1200</span>
          </div>
          <textarea
            id="ann-body"
            required
            maxLength={1200}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Share verified updates, drives, or policy notices..."
            className="ios-bubble-input mt-1.5 w-full rounded-xl p-3 text-xs"
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#F5F5F7]">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-4 w-4 accent-[#6EE7B7]"
            />
            Pin as primary green sticky-note announcement
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.97] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Publishing..." : "Publish Announcement"}
          </button>
        </div>
      </form>

      {pendingList && (
        <form
          onSubmit={handleReauth}
          className="liquid-glass rounded-[24px] border-[#FF453A]/30 p-5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF857D]">
            <Lock className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
            Confirm password to save announcements
          </div>
          <p className="mt-1 text-xs text-[#AEAEB2]">
            Platform setting changes require recent password re-verification.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <input
              type="password"
              required
              autoComplete="current-password"
              value={reauthPassword}
              onChange={(e) => setReauthPassword(e.target.value)}
              placeholder="Current admin password"
              className="ios-bubble-input h-10 min-w-[220px] flex-1 rounded-xl px-3 text-xs"
            />
            <button
              type="submit"
              disabled={reauthBusy}
              className="inline-flex h-10 items-center rounded-full bg-[#FF453A] px-5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {reauthBusy ? "Verifying..." : "Confirm & Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingList(null);
                setReauthPassword("");
              }}
              className="inline-flex h-10 items-center rounded-full border border-white/[0.14] px-4 text-xs text-[#C7C7CC]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 p-4 text-xs text-[#FF857D]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-[#6EE7B7]/25 bg-[#D7F0DC]/10 p-4 text-xs text-[#D7F0DC]">
          {notice}
        </div>
      )}

      <div className="liquid-glass overflow-hidden rounded-[28px]">
        <div className="border-b border-white/[0.08] bg-white/[0.04] px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#AEAEB2]">
          Published Announcements ({items.length})
        </div>
        {loading ? (
          <p className="p-6 text-xs text-[#AEAEB2]">Loading announcements...</p>
        ) : items.length === 0 ? (
          <p className="p-6 text-xs text-[#AEAEB2]">
            No announcements published yet. While empty, the green sticky note falls back to the core motive note.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#B7E1BF]/25 bg-[#D7F0DC]/12 px-2.5 py-0.5 text-[10px] font-medium text-[#D7F0DC]">
                      {item.category}
                    </span>
                    {item.is_pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FF453A]/30 bg-[#FF453A]/12 px-2 py-0.5 text-[10px] font-medium text-[#FF857D]">
                        <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                        Pinned
                      </span>
                    )}
                    <span className="text-[11px] text-[#8E8E93]">{formatDateIn(item.published_at)}</span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-[#F5F5F7]">{item.title}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#C7C7CC]">{item.body}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void togglePin(item.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-white/[0.14] px-3 text-[11px] font-medium text-[#F5F5F7] hover:bg-white/[0.08] disabled:opacity-50"
                  >
                    <Pin className="h-3 w-3" aria-hidden="true" />
                    {item.is_pinned ? "Unpin" : "Pin"}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void removeItem(item.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#FF453A]/30 px-3 text-[11px] font-medium text-[#FF857D] hover:bg-[#FF453A]/12 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
