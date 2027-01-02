import { NextRequest, NextResponse } from "next/server";

/**
 * Next.js 16 proxy stealth guard for /admin:
 * Returns a real HTTP 404 (before root loading.tsx can stream HTTP 200) whenever
 * an unauthenticated browser hits /admin directly. Authenticated staff sessions
 * pass through to the server-side /api/v1/auth/me + MFA check in /admin/page.tsx.
 */
export function proxy(req: NextRequest) {
  if (req.cookies.getAll().length === 0) {
    return NextResponse.rewrite(new URL("/__not_found_stealth__", req.url), {
      status: 404,
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
