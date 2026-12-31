"use client";

import { useState } from "react";
import Link from "next/link";
import { LockKeyhole } from "lucide-react";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/bff/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), new_password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Invalid or expired reset token.");
        return;
      }
      setStatus("Your password has been updated and previous sessions were signed out.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[82vh] items-center justify-center bg-[#050505] px-4 pb-16 pt-28 text-[#F5F5F7]">
      <div className="liquid-glass w-full max-w-[420px] rounded-[32px] p-7 sm:p-8">
        <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.06]">
          <LockKeyhole className="h-5 w-5 text-[#F5F5F7]" aria-hidden="true" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#F5F5F7]">Set a new password.</h1>
        <p className="mt-2 text-sm text-[#AEAEB2]">
          Paste your single-use reset token and choose a passphrase of at least 12 characters.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <input
            type="text"
            required
            placeholder="Reset token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="ios-bubble-input h-12 w-full rounded-2xl px-4 text-sm"
          />
          <input
            type="password"
            required
            minLength={12}
            placeholder="New password (min 12 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="ios-bubble-input h-12 w-full rounded-2xl px-4 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.98]"
          >
            {busy ? "Updating..." : "Update password"}
          </button>
          {error && (
            <p role="alert" className="rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 px-4 py-2.5 text-xs text-[#FF857D]">
              {error}
            </p>
          )}
          {status && (
            <p className="rounded-2xl border border-white/[0.10] bg-white/[0.05] px-4 py-3 text-xs text-[#AEAEB2]">
              {status}{" "}
              <Link href="/login" className="font-semibold text-[#F5F5F7] underline">
                Sign in
              </Link>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
