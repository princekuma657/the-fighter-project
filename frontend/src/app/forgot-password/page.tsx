"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/bff/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      setMessage(
        data?.message || "If an account matches that email, reset instructions have been queued.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[82vh] items-center justify-center bg-[#050505] px-4 pb-16 pt-28 text-[#F5F5F7]">
      <div className="liquid-glass w-full max-w-[420px] rounded-[32px] p-7 sm:p-8">
        <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.06]">
          <KeyRound className="h-5 w-5 text-[#F5F5F7]" aria-hidden="true" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#F5F5F7]">Reset password.</h1>
        <p className="mt-2 text-sm text-[#AEAEB2]">
          Enter your account email and we will send a single-use reset link if it exists.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-medium text-[#AEAEB2]">
              Email address
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.98]"
          >
            {busy ? "Sending..." : "Send reset instructions"}
          </button>
          {message && (
            <p className="rounded-2xl border border-white/[0.10] bg-white/[0.05] px-4 py-3 text-xs text-[#AEAEB2]">
              {message}
            </p>
          )}
          <p className="pt-2 text-center text-sm text-[#8E8E93]">
            <Link href="/login" className="font-semibold text-[#F5F5F7] hover:underline">
              Back to sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
