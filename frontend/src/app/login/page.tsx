"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Check, Copy, Eye, EyeOff, ShieldCheck, Smartphone, User } from "lucide-react";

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
  const [copiedKey, setCopiedKey] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Render QR code strictly client-side on <canvas> so the TOTP secret NEVER leaves the browser
  useEffect(() => {
    if (step !== "mfa_setup" || !otpauthUri || !qrCanvasRef.current) return;
    let cancelled = false;
    QRCode.toCanvas(qrCanvasRef.current, otpauthUri, {
      width: 212,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0B0B0B", light: "#FFFFFF" },
    })
      .then(() => {
        if (!cancelled) setQrFailed(false);
      })
      .catch(() => {
        if (!cancelled) setQrFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [step, otpauthUri]);

  async function copySetupKey() {
    if (!mfaSecret) return;
    try {
      await navigator.clipboard.writeText(mfaSecret);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      setCopiedKey(false);
    }
  }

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
      // Admin goes straight to stealth console; supporters go to their dashboard.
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
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#080808] text-[#F5F5F7] lg:grid lg:grid-cols-12">
      {/* Seamless Edge-to-Edge Blended Editorial Photography */}
      <div className="relative h-64 w-full shrink-0 overflow-hidden sm:h-72 lg:min-h-screen lg:h-full lg:col-span-7">
        <Image
          src="/images/login-gloves.webp"
          alt="Weathered matte-black and deep-crimson leather boxing gloves beside coiled hand wraps under warm studio rim lighting"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 62vw"
          className="pointer-events-none object-cover object-[50%_42%] lg:object-center"
        />
        {/* Seamless horizontal melt into #080808 form side on desktop */}
        <div
          className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(8,8,8,0.18)_0%,rgba(8,8,8,0.06)_38%,rgba(8,8,8,0.68)_78%,#080808_100%)] lg:block"
          aria-hidden="true"
        />
        {/* Soft top & bottom melt (also seamlessly blends into mobile form below) */}
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,8,8,0.52)_0%,rgba(8,8,8,0.08)_36%,rgba(8,8,8,0.62)_76%,#080808_100%)]"
          aria-hidden="true"
        />
        {/* Story nested directly inside the blended photo */}
        <div className="absolute inset-x-0 bottom-0 z-10 max-w-md px-6 pb-6 sm:px-10 sm:pb-8 lg:px-12 lg:pb-14">
          <p className="text-xs font-medium tracking-wide text-[#FF453A]">The Fighter Project</p>
          <p className="mt-1.5 text-lg font-semibold leading-snug text-[#F5F5F7] sm:text-2xl">
            Built for fighters. Powered by people.
          </p>
          <p className="mt-2 hidden text-sm leading-relaxed text-[#C7C7CC]/90 sm:block">
            Track your gear sponsorships, receipts, and verified delivery updates in one private space.
          </p>
        </div>
      </div>

      {/* Right Clean Black iOS Form — seamlessly merged with zero dividing seam */}
      <div className="relative z-10 flex flex-1 items-center justify-center bg-[#080808] px-6 pb-14 pt-6 sm:px-10 lg:col-span-5 lg:-ml-16 lg:bg-transparent lg:px-10 lg:pb-16 lg:pl-0 lg:pt-24 xl:px-14">
        <div className="w-full max-w-[400px]">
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
            <form onSubmit={handleMfaSubmit} className="mt-8 space-y-5">
              {step === "mfa_setup" && mfaSecret && (
                <div className="space-y-4 rounded-[28px] border border-white/[0.12] bg-[#141416] p-5 text-xs text-[#C7C7CC]">
                  {otpauthUri && (
                    <div className="flex flex-col items-center gap-3.5">
                      <p className="text-center text-xs font-medium text-[#F5F5F7]">
                        Scan this QR code with Google Authenticator
                      </p>
                      <div className="flex items-center justify-center rounded-3xl bg-white p-3 shadow-lg">
                        <canvas
                          ref={qrCanvasRef}
                          width={212}
                          height={212}
                          aria-label="Authenticator app QR code"
                          className="block h-[212px] w-[212px]"
                        />
                      </div>
                      {qrFailed && (
                        <p className="text-center text-[11px] text-[#FF857D]">
                          QR preview unavailable — use the button or manual key below.
                        </p>
                      )}
                      <a
                        href={otpauthUri}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-white/[0.08] px-4 text-xs font-semibold text-[#F5F5F7] transition-all hover:bg-white/[0.14] active:scale-[0.98]"
                      >
                        <Smartphone className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
                        Open in Google Authenticator
                      </a>
                      <p className="text-center text-[11px] leading-relaxed text-[#8E8E93]">
                        On your phone, tap the button above to add this account automatically. Every future admin sign-in requires a fresh 6-digit code.
                      </p>
                    </div>
                  )}

                  <div className="space-y-2 border-t border-white/[0.08] pt-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#AEAEB2]">Manual setup key</span>
                      <button
                        type="button"
                        onClick={() => void copySetupKey()}
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.14] px-2.5 py-1 text-[11px] font-medium text-[#F5F5F7] hover:bg-white/[0.10]"
                      >
                        {copiedKey ? (
                          <>
                            <Check className="h-3 w-3 text-[#6EE7B7]" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="break-all rounded-xl bg-black/40 px-3 py-2 font-mono text-[11px] text-[#F5F5F7]">
                      {mfaSecret}
                    </p>
                  </div>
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
                  inputMode={step === "mfa_setup" ? "numeric" : "text"}
                  autoComplete="one-time-code"
                  placeholder={step === "mfa_setup" ? "123456" : "6-digit code or recovery code"}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  className="ios-bubble-input mt-2 h-12 w-full rounded-2xl px-4 text-center text-base font-semibold tracking-[0.25em]"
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
                {busy ? "Verifying..." : step === "mfa_setup" ? "Verify & activate MFA" : "Verify & continue"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
