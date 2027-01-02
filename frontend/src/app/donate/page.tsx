import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Backwards-compatible redirect so existing /donate links land cleanly on /support. */
export default async function DonateRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; amount?: string }>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  if (params.campaign) qs.set("campaign", params.campaign);
  if (params.amount) qs.set("amount", params.amount);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/support${suffix}`);
}
