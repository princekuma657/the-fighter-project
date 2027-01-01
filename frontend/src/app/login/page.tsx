"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ShieldCheck, User } from "lucide-react";

/**
 * Premium dark split-screen Sign In page for The Fighter Project.
 * Preserves existing session, cookie, CSRF, and mandatory staff MFA flows.
 */
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [step, setStep] = useState<"credentials" | "mfa_verify" | "mfa_setup">("credentials");
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/bff/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Invalid email or password.");
        return;
      }
      if (data.mfa_setup_required) {
        const sRes = await fetch("/api/bff/auth/mfa/setup", { method: "POST" });
        const sData = await sRes.json();
        if (sRes.ok) {
          setMfaSecret(sData.secret);
          setOtpauthUri(sData.otpauth_uri);
          setStep("mfa_setup");
          return;
        }
      }
      if (data.mfa_required) {
        setStep("mfa_verify");
        return;
      }
      router.push(data.user?.is_staff ? "/admin" : "/donor");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint = step === "mfa_setup" ? "/api/bff/auth/mfa/confirm" : "/api/bff/auth/mfa/verify";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Invalid verification code.");
        return;
      }
      if (data.recovery_codes) {
        setRecoveryCodes(data.recovery_codes);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error during verification.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#080808] p-3 pt-20 text-[#F5F5F7] sm:p-5 sm:pt-24 lg:grid-cols-2 lg:gap-8 lg:p-6 lg:pt-24">
      {/* Left Rounded Cinematic Editorial Panel */}
      <div className="relative flex h-56 items-end overflow-hidden rounded-[28px] bg-[#101012] p-6 sm:h-64 sm:p-10 lg:h-[calc(100svh-7.5rem)] lg:min-h-[600px] lg:rounded-[32px]">
        <div
          className="hero-ambient-spotlight pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <span
          aria-hidden="true"
          className="font-poster pointer-events-none absolute inset-x-0 top-[14%] select-none text-center text-[clamp(4rem,13vw,11rem)] uppercase leading-[0.82] text-white/95"
        >
          FIGHT
          <br />
          FOR
        </span>
        <Image
          src="/images/boxer-hero.webp"
          alt="Illustrative editorial boxing campaign silhouette"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="pointer-events-none object-contain object-bottom pt-6"
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#080808]/90 via-[#080808]/35 to-transparent"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-sm">
          <p className="text-xs font-medium text-white/85">The Fighter Project</p>
          <p className="mt-1 text-lg font-semibold text-[#F5F5F7] sm:text-xl">
            Built for fighters. Powered by people.
          </p>
        </div>
      </div>

      {/* Right Clean Black iOS Form Panel */}
      <div className="flex items-center justify-center px-3 py-10 sm:px-8 lg:py-12">
        <div className="w-full max-w-[420px]">
          <div className="liquid-glass-overlay mb-6 inline-flex h-12 w-12 items-center justify-center rounded-full text-[#F5F5F7]">
            {step === "credentials" ? (
              <User className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-[#FF453A]" aria-hidden="true" />
            )}
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-[#F5F5F7] sm:text-4xl">
            {step === "credentials"
              ? "Welcome back."
              : step === "mfa_setup"
                ? "Set up two-factor security."
                : "Verify your identity."}
          </h1>
          <p className="mt-2 text-sm text-[#AEAEB2]">
            {step === "credentials"
              ? "Good to have you in our corner."
              : step === "mfa_setup"
                ? "Staff accounts require an authenticator app before entering the console."
                : "Enter the 6-digit code from your authenticator app or a recovery code."}
          </p>

          {recoveryCodes ? (
            <div className="mt-8 space-y-5">
              <p className="text-sm text-[#AEAEB2]">
                Save these single-use recovery codes in a secure place. They are shown only once.
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-[24px] border border-white/[0.10] bg-[#1C1C1E] p-4 font-mono text-xs text-[#F5F5F7]">
                {recoveryCodes.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => router.push("/admin")}
                className="h-12 w-full rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.98]"
              >
                Continue to Console
              </button>
            </div>
          ) : step === "credentials" ? (
            <form onSubmit={handleLogin} className="mt-8 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-[#AEAEB2]">
                  Email address
                </label>
                <input
                  id="login-email"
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
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="text-xs font-medium text-[#AEAEB2]">
                    Password
                  </label>
                  <Link href="/forgot-password" className="text-xs font-medium text-[#AEAEB2] hover:text-[#F5F5F7]">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative mt-2 flex items-center">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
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
                {busy ? "Signing in..." : "Sign in"}
              </button>

              <p className="pt-4 text-center text-sm text-[#8E8E93]">
                New here?{" "}
                <Link href="/register" className="font-semibold text-[#F5F5F7] hover:underline">
                  Join the project
                </Link>
              </p>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="mt-8 space-y-4">
              {step === "mfa_setup" && mfaSecret && (
                <div className="space-y-2 rounded-[24px] border border-white/[0.10] bg-[#1C1C1E] p-4 text-xs text-[#AEAEB2]">
                  <p className="font-semibold text-[#F5F5F7]">Authenticator setup key</p>
                  <p className="break-all font-mono text-[#F5F5F7]">{mfaSecret}</p>
                  {otpauthUri && <p className="break-all text-[11px] text-[#8E8E93]">{otpauthUri}</p>}
                </div>
              )}
              <div>
                <label htmlFor="mfa-code" className="block text-xs font-medium text-[#AEAEB2]">
                  {step === "mfa_setup" ? "6-digit authenticator code" : "Verification or recovery code"}
                </label>
                <input
                  id="mfa-code"
                  type="text"
                  required
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-sm tracking-widest"
                />
              </div>
              {error && (
                <p role="alert" className="rounded-2xl border border-[#FF453A]/30 bg-[#FF453A]/10 px-4 py-2.5 text-xs text-[#FF857D]">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="h-12 w-full rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] transition-all hover:bg-white active:scale-[0.98]"
              >
                {busy ? "Verifying..." : "Verify & continue"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
