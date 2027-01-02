import { AdSlot } from "@/components/AdSlot";
import { getPublicConfig } from "@/server/api";

export const dynamic = "force-dynamic";
export const metadata = { title: "About" };

export default async function AboutPage() {
  const config = await getPublicConfig();

  return (
    <div className="bg-[#050505] pb-24 pt-24 text-[#F5F5F7] sm:pt-32">
      <div className="mx-auto max-w-3xl px-4 sm:px-8">
        <p className="text-xs font-medium text-[#FF453A]">Built for fighters. Powered by people.</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F5F5F7] sm:text-6xl">
          About {config.brand_name}.
        </h1>
        <div className="mt-10 space-y-6 text-base leading-relaxed text-[#AEAEB2]">
          <p>
            <strong className="text-[#F5F5F7]">The Fighter Project</strong> exists so promising
            fighters in India never miss training or competition because they cannot afford safe,
            reliable gear.
          </p>
          <p>
            We keep things simple and direct. Rather than transferring cash to athletes, every
            contribution is reserved for a specific verified equipment requirement — gloves, ring
            shoes, headguards, protective wear, or conditioning tools.
          </p>
          <p>
            Our team purchases gear from vetted vendors under independent two-person approval and
            shares clear delivery updates with supporters while protecting athletes&apos; private
            information.
          </p>
          <p>
            Operating expenses are kept separate from fighter support funds. When approved, restrained display
            advertising may appear only on select editorial pages — never inside checkout, supporter
            accounts, tracking views, or sign-in screens.
          </p>
        </div>
        <div className="mt-14">
          <AdSlot placementKey="public_content_footer" />
        </div>
      </div>
    </div>
  );
}
