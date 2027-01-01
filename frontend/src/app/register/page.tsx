"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Eye, EyeOff, UserPlus } from "lucide-react";

/**
 * Premium dark split-screen Registration page for The Fighter Project.
 * Optional donor registration only — no fighter or staff self-registration.
 */
export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    setBusy(true);
    try {
      const res = await fetch("/api/bff/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName.trim(), email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Could not create your account.");
        return;
      }
      setDone(data?.message || "Your account has been created. You can sign in now.");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#080808] p-3 pt-20 text-[#F5F5F7] sm:p-5 sm:pt-24 lg:grid-cols-2 lg:gap-8 lg:p-6 lg:pt-24">
      {/* Left Rounded Cinematic Panel */}
      <div className="relative flex h-56 items-end overflow-hidden rounded-[28px] bg-[#101012] p-6 sm:h-64 sm:p-10 lg:h-[calc(100svh-7.5rem)] lg:min-h-[600px] lg:rounded-[32px]">
        <Image
          src="/images/hero-ring.jpg"
          alt="Classic boxing ring lit by morning light"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808]/90 via-[#080808]/35 to-[#080808]/20"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-sm">
          <p className="text-xs font-medium text-white/85">The Fighter Project</p>
          <p className="mt-1 text-lg font-semibold text-[#F5F5F7] sm:text-xl">
            Sponsor gear directly. Follow every delivery from ring to receipt.
          </p>
        </div>
      </div>

      {/* Right Clean Black iOS Form */}
      <div className="flex items-center justify-center px-3 py-10 sm:px-8 lg:py-12">
        <div className="w-full max-w-[420px]">
          <div className="liquid-glass-overlay mb-6 inline-flex h-12 w-12 items-center justify-center rounded-full text-[#F5F5F7]">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-4xl">
            Join the project.
          </h1>
          <p className="mt-2 text-sm text-[#AEAEB2]">
            Be part of a stronger future for boxing. Accounts are optional — you can always support as a guest.
          </p>

          {done ? (
            <div className="mt-8 space-y-5 rounded-[28px] border border-white/[0.10] bg-[#1C1C1E] p-6 text-sm text-[#AEAEB2]">
              <p className="text-[#F5F5F7]">{done}</p>
              <Link
                href="/login"
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#080808]"
              >
                Go to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-[#AEAEB2]">
                  Full name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your name"
                  className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-sm"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-[#AEAEB2]">
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-sm"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-xs font-medium text-[#AEAEB2]">
                  Password (at least 12 characters)
                </label>
                <div className="relative mt-2 flex items-center">
                  <input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={12}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose a strong passphrase"
                    className="ios-bubble-input h-12 w-full rounded-2xl pl-4 pr-12 text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#AEAEB2] transition-colors hover:bg-white/10 hover:text-[#F5F5F7]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 px-4 py-2.5 text-xs text-[#FF857D]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-2 h-12 w-full rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.98] disabled:opacity-50"
              >
                {busy ? "Creating account..." : "Create donor account"}
              </button>

              <p className="pt-4 text-center text-sm text-[#8E8E93]">
                Already have an account?{" "}
                <Link href="/login" className="font-semibold text-[#F5F5F7] hover:underline">
                  Sign in
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
