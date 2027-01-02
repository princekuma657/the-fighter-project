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
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#080808] text-[#F5F5F7] lg:grid lg:grid-cols-12">
      {/* Seamless Edge-to-Edge Blended Photography */}
      <div className="relative h-64 w-full shrink-0 overflow-hidden sm:h-72 lg:min-h-screen lg:h-full lg:col-span-7">
        <Image
          src="/images/hero-ring.jpg"
          alt="Classic boxing ring lit by morning light"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 62vw"
          className="pointer-events-none object-cover object-center"
        />
        <div
          className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(8,8,8,0.18)_0%,rgba(8,8,8,0.12)_38%,rgba(8,8,8,0.72)_78%,#080808_100%)] lg:block"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,8,8,0.52)_0%,rgba(8,8,8,0.12)_36%,rgba(8,8,8,0.68)_76%,#080808_100%)]"
          aria-hidden="true"
        />
        <div className="absolute inset-x-0 bottom-0 z-10 max-w-md px-6 pb-6 sm:px-10 sm:pb-8 lg:px-12 lg:pb-14">
          <p className="text-xs font-medium tracking-wide text-[#FF453A]">The Fighter Project</p>
          <p className="mt-1.5 text-lg font-semibold leading-snug text-[#F5F5F7] sm:text-2xl">
            Sponsor gear directly. Follow every delivery from ring to receipt.
          </p>
        </div>
      </div>

      {/* Right Clean Black iOS Form — seamlessly merged */}
      <div className="relative z-10 flex flex-1 items-center justify-center bg-[#080808] px-6 pb-14 pt-6 sm:px-10 lg:col-span-5 lg:-ml-16 lg:bg-transparent lg:px-10 lg:pb-16 lg:pl-0 lg:pt-24 xl:px-14">
        <div className="w-full max-w-[400px]">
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
                {busy ? "Creating account..." : "Create supporter account"}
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
