import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, MapPin, ShieldCheck, Trophy } from "lucide-react";
import { formatDateIn, formatInr } from "@/lib/format";
import { getFighterProfile } from "@/server/api";

export const dynamic = "force-dynamic";

export default async function FighterProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const fighter = await getFighterProfile(slug);
  if (!fighter) notFound();

  const cover = fighter.cover_path || fighter.portrait_path || "/images/hero-ring.jpg";
  const portrait = fighter.portrait_path || "/images/story-training.jpg";
  const primaryActive = fighter.campaigns.find((c) => c.accepts_donations && c.remaining_paise > 0);

  return (
    <div className="bg-[#050505] pb-24 text-[#F5F5F7]">
      <section className="relative flex min-h-[58svh] items-end overflow-hidden bg-[#080808] pt-28">
        <Image src={cover} alt={`${fighter.display_name} training backdrop`} fill priority sizes="100vw" className="object-cover opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/55 to-transparent" aria-hidden="true" />
        <div className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-5 pb-12 sm:flex-row sm:items-end sm:px-8">
          <div className="relative h-44 w-36 shrink-0 overflow-hidden rounded-[28px] border border-white/15 bg-[#1C1C1E] shadow-2xl">
            <Image src={portrait} alt={`${fighter.display_name} portrait`} fill sizes="144px" className="object-cover" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {fighter.verification_badge && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF453A] px-3 py-1 text-xs font-semibold text-white">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verified athlete
                </span>
              )}
              <span className="rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-xs text-[#F5F5F7] backdrop-blur-md">
                {fighter.boxing_category}
              </span>
              {fighter.weight_class && (
                <span className="rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-xs text-[#F5F5F7] backdrop-blur-md">
                  {fighter.weight_class}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-display text-5xl font-extrabold uppercase leading-none text-[#F5F5F7] sm:text-7xl">
              {fighter.display_name}
            </h1>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#AEAEB2]">
              <MapPin className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
              {fighter.public_city}, {fighter.public_state}
              {fighter.stance ? ` · ${fighter.stance}` : ""}
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-14 grid max-w-[1280px] gap-12 px-5 sm:px-8 lg:grid-cols-12">
        <div className="space-y-14 lg:col-span-8">
          <section>
            <p className="text-xs font-medium text-[#FF453A]">Biography</p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#F5F5F7]">The journey</h2>
            <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-[#AEAEB2]">
              {fighter.full_story}
            </p>
          </section>

          <section>
            <p className="text-xs font-medium text-[#FF453A]">Verified equipment needs</p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#F5F5F7]">Sponsor gear</h2>
            {fighter.campaigns.length > 0 ? (
              <div className="mt-6 space-y-6">
                {fighter.campaigns.map((c) => {
                  const pct = Math.max(0, Math.min(100, c.progress_percent));
                  return (
                    <div key={c.id} className="liquid-glass grid gap-6 rounded-[28px] p-5 sm:grid-cols-3 sm:p-6">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-[20px] bg-[#F5F3EE]">
                        <Image src={c.image_path || "/images/product-gloves.webp"} alt={c.equipment_category} fill sizes="240px" className="object-cover" />
                      </div>
                      <div className="sm:col-span-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#FF453A]">{c.equipment_category} · Qty {c.required_quantity}</span>
                          <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[#F5F5F7]">{c.state}</span>
                        </div>
                        <h3 className="mt-2 text-2xl font-bold text-[#F5F5F7]">{c.title}</h3>
                        <p className="mt-1.5 text-sm text-[#AEAEB2]">{c.description}</p>
                        <div className="mt-4 h-[3px] w-full overflow-hidden rounded-full bg-white/[0.12]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                          <div className="progress-bar-fill h-full rounded-full bg-[#FF453A]" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="mt-2 flex flex-wrap justify-between text-xs text-[#8E8E93]">
                          <span><strong className="text-[#F5F5F7]">{formatInr(c.verified_raised_paise)}</strong> raised of {formatInr(c.goal_paise)} ({pct}%)</span>
                          <span>{formatInr(c.remaining_paise)} remaining</span>
                        </div>
                        {c.accepts_donations && c.remaining_paise > 0 && (
                          <div className="mt-5 flex flex-wrap gap-2.5">
                            <Link href={`/support?campaign=${encodeURIComponent(c.id)}`} className="inline-flex h-10 items-center rounded-full border border-white/[0.16] bg-white/[0.06] px-5 text-xs font-semibold text-[#F5F5F7] hover:bg-white/[0.12]">
                              Partial sponsorship
                            </Link>
                            <Link href={`/support?campaign=${encodeURIComponent(c.id)}&amount=${c.remaining_paise}`} className="inline-flex h-10 items-center rounded-full bg-[#F5F5F7] px-5 text-xs font-semibold text-[#080808] hover:bg-white">
                              Cover remaining ({formatInr(c.remaining_paise)})
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#8E8E93]">No published equipment needs yet.</p>
            )}
          </section>

          <section>
            <h2 className="text-3xl font-bold tracking-tight text-[#F5F5F7]">Updates &amp; delivery history</h2>
            {fighter.deliveries.length === 0 && fighter.updates.length === 0 ? (
              <p className="mt-3 text-sm text-[#8E8E93]">No updates or deliveries published yet.</p>
            ) : (
              <div className="mt-6 space-y-4">
                {fighter.deliveries.map((d) => (
                  <div key={d.id} className="rounded-[24px] border border-white/[0.08] bg-[#111113] p-5">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#FF857D]">
                      <CheckCircle2 className="h-4 w-4 text-[#FF453A]" aria-hidden="true" />
                      Delivered · {formatDateIn(d.confirmed_at)}
                    </div>
                    <p className="mt-2 text-sm text-[#F5F5F7]">{d.public_summary}</p>
                    <p className="mt-1 text-xs text-[#8E8E93]">{d.condition_notes}</p>
                  </div>
                ))}
                {fighter.updates.map((u) => (
                  <div key={u.id} className="rounded-[24px] border border-white/[0.08] bg-[#111113] p-5">
                    <div className="text-xs text-[#8E8E93]">{formatDateIn(u.published_at)}</div>
                    <h3 className="mt-1 text-lg font-semibold text-[#F5F5F7]">{u.title}</h3>
                    <p className="mt-1 text-sm text-[#AEAEB2]">{u.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-6">
            {primaryActive && (
              <div className="liquid-glass rounded-[28px] p-6">
                <p className="text-xs font-medium text-[#FF453A]">Active campaign</p>
                <h2 className="mt-2 text-2xl font-bold text-[#F5F5F7]">{primaryActive.title}</h2>
                <div className="mt-4 text-3xl font-bold tabular-nums text-[#F5F5F7]">
                  {formatInr(primaryActive.remaining_paise)}
                </div>
                <p className="text-xs text-[#8E8E93]">remaining to complete this gear order</p>
                <Link href={`/support?campaign=${encodeURIComponent(primaryActive.id)}`} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] hover:bg-white">
                  Support {fighter.display_name} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            )}

            <div className="liquid-glass rounded-[28px] p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#F5F5F7]">
                <Trophy className="h-5 w-5 text-[#FF453A]" aria-hidden="true" /> Achievements
              </h2>
              {fighter.achievements.length > 0 ? (
                <ul className="mt-4 divide-y divide-white/[0.08] text-sm">
                  {fighter.achievements.map((a) => (
                    <li key={a.id} className="py-3">
                      <div className="font-semibold text-[#F5F5F7]">{a.title}</div>
                      <div className="text-xs text-[#8E8E93]">{a.competition} · {a.year} · {a.result}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-[#8E8E93]">No verified competition records added yet.</p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {primaryActive && (
        <div className="fixed inset-x-3 bottom-3 z-40 safe-bottom lg:hidden">
          <Link href={`/support?campaign=${encodeURIComponent(primaryActive.id)}`} className="flex h-12 w-full items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-semibold text-[#080808] shadow-2xl">
            Sponsor {fighter.display_name} · {formatInr(primaryActive.remaining_paise)} left
          </Link>
        </div>
      )}
    </div>
  );
}
