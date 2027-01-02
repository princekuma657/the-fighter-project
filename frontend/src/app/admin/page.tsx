import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AdminConsoleClient } from "@/components/admin/AdminConsoleClient";
import { getBackendBaseUrl } from "@/server/api";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
};

/**
 * Server-side stealth gate:
 * Any unauthenticated visitor, non-staff account, or session without verified MFA
 * receives a REAL HTTP 404 — identical to any nonexistent route — with zero hint
 * that an admin workspace exists at this URL.
 */
export default async function AdminPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  if (!cookieHeader) {
    notFound();
  }

  let roles: string[] = [];
  let authorized = false;

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      Cookie: cookieHeader,
    };
    const internalSecret = process.env.INTERNAL_BFF_SECRET;
    if (internalSecret && internalSecret.length >= 24) {
      headers["x-internal-bff-secret"] = internalSecret;
    }
    const res = await fetch(`${getBackendBaseUrl()}/api/v1/auth/me`, {
      cache: "no-store",
      headers,
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const me = (await res.json()) as {
        is_staff?: boolean;
        mfa_verified?: boolean;
        roles?: string[];
      };
      if (me.is_staff === true && me.mfa_verified === true) {
        authorized = true;
        roles = Array.isArray(me.roles) ? me.roles : [];
      }
    }
  } catch {
    notFound();
  }

  if (!authorized) {
    notFound();
  }

  return <AdminConsoleClient roles={roles} />;
}
