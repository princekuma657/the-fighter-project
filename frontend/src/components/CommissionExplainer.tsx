"use client";

import { useRef, useState } from "react";
import { Flip, prefersReducedMotion, registerGsapPlugins, useGSAP } from "@/lib/motion";

const AMOUNTS = [500, 1000, 2500, 5000];
const ESTIMATED_GATEWAY_FEE_RATE = 0.02; // Illustrative ~2% gateway processing estimate

/**
 * Interactive 0% commission explainer using GSAP Flip pill indicator.
 */
export function CommissionExplainer() {
  const [amount, setAmount] = useState(1000);
  const scopeRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);

  const estFee = Math.round(amount * ESTIMATED_GATEWAY_FEE_RATE);
  const estGear = amount - estFee;
  const gearPercent = Math.round((estGear / amount) * 100);

  const handleSelect = (val: number) => {
    if (val === amount) return;
    registerGsapPlugins();
    if (pillRef.current && !prefersReducedMotion()) {
      flipStateRef.current = Flip.getState(pillRef.current);
    }
    setAmount(val);
  };

  useGSAP(
    () => {
      registerGsapPlugins();
      if (flipStateRef.current && !prefersReducedMotion()) {
        Flip.from(flipStateRef.current, { duration: 0.36, ease: "power3.out", absolute: true });
      }
      flipStateRef.current = null;
    },
    { scope: scopeRef, dependencies: [amount] },
  );

  return (
    <div ref={scopeRef} className="liquid-glass mt-8 min-w-0 rounded-[32px] p-5 sm:p-8 lg:p-10">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#FF453A]">Zero platform commission</p>
          <h3 className="mt-1.5 text-2xl font-medium tracking-tight text-[#F5F5F7] sm:text-3xl">
            Where your contribution goes.
          </h3>
          <p className="mt-1.5 max-w-xl text-sm text-[#C7C7CC]">
            Illustrative policy example in INR. We charge ₹0 platform commission — operating expenses
            are kept separate from equipment funds.
          </p>
        </div>

        <div
          role="group"
          aria-label="Choose illustrative INR amount"
          className="liquid-glass-pill grid w-full max-w-full shrink-0 grid-cols-2 gap-1 rounded-[24px] p-1 sm:inline-flex sm:w-fit sm:rounded-full"
        >
          {AMOUNTS.map((val) => {
            const active = val === amount;
            return (
              <button
                key={val}
                type="button"
                onClick={() => handleSelect(val)}
                className={`relative rounded-full px-3 py-2 text-xs font-semibold tabular-nums transition-colors sm:px-4 ${
                  active ? "text-[#080808]" : "text-[#C7C7CC] hover:text-[#F5F5F7]"
                }`}
              >
                {active && (
                  <span
                    ref={pillRef}
                    data-flip-id="commission-active-pill"
                    className="absolute inset-0 rounded-full bg-[#F5F5F7]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">₹{val.toLocaleString("en-IN")}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Visual allocation bar */}
      <div className="mt-8">
        <div
          className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.08]"
          role="img"
          aria-label={`Illustrative breakdown: ${gearPercent} percent equipment and delivery, 2 percent estimated payment fee, 0 percent platform commission`}
        >
          <div
            className="progress-bar-fill h-full bg-[#F5F5F7]"
            style={{ width: `${gearPercent}%` }}
          />
          <div
            className="progress-bar-fill h-full bg-[#FF453A]"
            style={{ width: `${100 - gearPercent}%` }}
          />
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.03] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs text-[#C7C7CC]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F5F5F7]" aria-hidden="true" />
              Equipment &amp; delivery
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums text-[#F5F5F7] sm:text-3xl">
              ₹{estGear.toLocaleString("en-IN")}
            </div>
            <div className="mt-1 text-xs text-[#8E8E93]">~{gearPercent}% est. after payment fee</div>
          </div>

          <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.03] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs text-[#C7C7CC]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF453A]" aria-hidden="true" />
              Payment processing (est.)
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums text-[#F5F5F7] sm:text-3xl">
              ₹{estFee.toLocaleString("en-IN")}
            </div>
            <div className="mt-1 text-xs text-[#8E8E93]">Actual fee varies by UPI / card</div>
          </div>

          <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.03] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs text-[#C7C7CC]">
              <span className="h-2.5 w-2.5 rounded-full border border-white/40" aria-hidden="true" />
              Platform commission
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums text-[#F5F5F7] sm:text-3xl">
              ₹0
            </div>
            <div className="mt-1 text-xs text-[#8E8E93]">0% taken by The Fighter Project</div>
          </div>
        </div>
      </div>

      <p className="mt-5 text-[11px] leading-relaxed text-[#8E8E93]">
        Illustrative estimate only — not a live transaction record. Exact payment gateway fees and
        net restricted funds are recorded per transaction in the public transparency ledger.
      </p>
    </div>
  );
}
