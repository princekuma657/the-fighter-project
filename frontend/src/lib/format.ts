export function formatInr(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(rupees);
  const sign = safe < 0 ? "-" : "";
  if (rem === 0) {
    return `${sign}₹${formatted}`;
  }
  return `${sign}₹${formatted}.${String(rem).padStart(2, "0")}`;
}

export function formatDateIn(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export const ALLOWED_AD_PAGES = new Set([
  "/fighters",
  "/stories",
  "/how-it-works",
  "/about",
  "/privacy-policy",
]);

export const PROHIBITED_AD_PREFIXES = [
  "/support",
  "/donate",
  "/checkout",
  "/payment",
  "/login",
  "/register",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/donor",
  "/track",
  "/admin",
  "/transparency",
];

export function isRealPublicEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed.includes("@")) return false;
  if (trimmed.endsWith("@example.org") || trimmed.endsWith("@example.com") || trimmed.endsWith("@example.net")) {
    return false;
  }
  return true;
}

export function isAdPathPermitted(pathname: string): boolean {
  const clean = pathname.split("?")[0]?.split("#")[0] ?? "/";
  if (PROHIBITED_AD_PREFIXES.some((p) => clean === p || clean.startsWith(`${p}/`))) {
    return false;
  }
  if (ALLOWED_AD_PAGES.has(clean)) return true;
  if (clean.startsWith("/stories/")) return true;
  return false;
}
