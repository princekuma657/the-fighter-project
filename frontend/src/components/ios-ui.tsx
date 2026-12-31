import Link from "next/link";
import type { ReactNode } from "react";

type PillVariant = "primary" | "glass" | "accent" | "subtle";

const PILL_STYLES: Record<PillVariant, string> = {
  primary:
    "bg-[#F5F5F7] text-[#080808] hover:bg-white shadow-[0_6px_20px_rgba(0,0,0,0.28)] active:scale-[0.97]",
  glass:
    "bg-white/[0.06] text-[#F5F5F7] border border-white/[0.12] backdrop-blur-md hover:bg-white/[0.11] hover:border-white/20 active:scale-[0.97]",
  accent:
    "bg-[#FF453A] text-white hover:bg-[#FF5A50] shadow-[0_6px_20px_rgba(255,69,58,0.25)] active:scale-[0.97]",
  subtle:
    "bg-[#1C1C1E] text-[#F5F5F7] border border-white/[0.08] hover:bg-[#2C2C2E] active:scale-[0.97]",
};

export function PillLink({
  href,
  variant = "primary",
  className = "",
  children,
}: {
  href: string;
  variant?: PillVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-all duration-200 ${PILL_STYLES[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function PillButton({
  variant = "primary",
  className = "",
  type = "button",
  disabled,
  onClick,
  children,
}: {
  variant?: PillVariant;
  className?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-45 ${PILL_STYLES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function StatusPill({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "accent" | "success";
  children: ReactNode;
}) {
  const styles =
    tone === "accent"
      ? "bg-[#FF453A]/15 text-[#FF857D] border-[#FF453A]/25"
      : tone === "success"
        ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/25"
        : "bg-white/[0.06] text-[#F5F5F7] border-white/[0.12]";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${styles}`}>
      {children}
    </span>
  );
}

export function BubbleCard({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`rounded-[28px] border border-white/[0.10] bg-[#111113] p-6 sm:p-8 ${className}`}>
      {children}
    </div>
  );
}
