import { NextRequest, NextResponse } from "next/server";
import { getBackendBaseUrl } from "@/server/api";

// Explicit allowlist of BFF endpoints — NEVER an unrestricted generic proxy.
const ALLOWLIST: Array<{ method: string; pattern: RegExp }> = [
  { method: "GET", pattern: /^\/config\/public$/ },
  { method: "GET", pattern: /^\/announcements$/ },
  { method: "GET", pattern: /^\/impact\/stats$/ },
  { method: "GET", pattern: /^\/transparency$/ },
  { method: "GET", pattern: /^\/fighters$/ },
  { method: "GET", pattern: /^\/fighters\/[a-z0-9-]+$/ },
  { method: "GET", pattern: /^\/ads\/config$/ },
  { method: "POST", pattern: /^\/auth\/register$/ },
  { method: "POST", pattern: /^\/auth\/verify-email$/ },
  { method: "POST", pattern: /^\/auth\/login$/ },
  { method: "POST", pattern: /^\/auth\/logout$/ },
  { method: "GET", pattern: /^\/auth\/me$/ },
  { method: "POST", pattern: /^\/auth\/mfa\/setup$/ },
  { method: "POST", pattern: /^\/auth\/mfa\/confirm$/ },
  { method: "POST", pattern: /^\/auth\/mfa\/verify$/ },
  { method: "POST", pattern: /^\/auth\/reauth$/ },
  { method: "POST", pattern: /^\/auth\/forgot-password$/ },
  { method: "POST", pattern: /^\/auth\/reset-password$/ },
  { method: "POST", pattern: /^\/donations\/checkout$/ },
  { method: "POST", pattern: /^\/donations\/[0-9a-f-]{36}\/sandbox-confirm$/ },
  { method: "POST", pattern: /^\/guest\/exchange$/ },
  { method: "GET", pattern: /^\/guest\/tracking$/ },
  { method: "POST", pattern: /^\/guest\/recover$/ },
  { method: "GET", pattern: /^\/donor\/donations$/ },
  { method: "GET", pattern: /^\/donor\/donations\/[0-9a-f-]{36}$/ },
  { method: "GET", pattern: /^\/donor\/receipts\/[0-9a-f-]{36}$/ },
  { method: "PATCH", pattern: /^\/donor\/profile$/ },
  { method: "GET", pattern: /^\/donor\/sessions$/ },
  { method: "DELETE", pattern: /^\/donor\/sessions\/[0-9a-f-]{36}$/ },
  { method: "POST", pattern: /^\/donor\/account\/delete-request$/ },
  { method: "GET", pattern: /^\/admin\/overview$/ },
  { method: "GET", pattern: /^\/admin\/fighters$/ },
  { method: "POST", pattern: /^\/admin\/fighters$/ },
  { method: "POST", pattern: /^\/admin\/fighters\/[0-9a-f-]{36}\/consents$/ },
  { method: "POST", pattern: /^\/admin\/fighters\/[0-9a-f-]{36}\/verify$/ },
  { method: "POST", pattern: /^\/admin\/fighters\/[0-9a-f-]{36}\/publish$/ },
  { method: "POST", pattern: /^\/admin\/fighters\/[0-9a-f-]{36}\/archive$/ },
  { method: "GET", pattern: /^\/admin\/campaigns$/ },
  { method: "POST", pattern: /^\/admin\/campaigns$/ },
  { method: "POST", pattern: /^\/admin\/campaigns\/[0-9a-f-]{36}\/transition$/ },
  { method: "GET", pattern: /^\/admin\/donations$/ },
  { method: "GET", pattern: /^\/admin\/ledger\/accounts$/ },
  { method: "GET", pattern: /^\/admin\/reports\/ledger\.csv$/ },
  { method: "GET", pattern: /^\/admin\/refunds$/ },
  { method: "POST", pattern: /^\/admin\/refunds$/ },
  { method: "POST", pattern: /^\/admin\/refunds\/[0-9a-f-]{36}\/decide$/ },
  { method: "GET", pattern: /^\/admin\/reconciliation$/ },
  { method: "GET", pattern: /^\/admin\/vendors$/ },
  { method: "POST", pattern: /^\/admin\/vendors$/ },
  { method: "POST", pattern: /^\/admin\/purchase-orders$/ },
  { method: "POST", pattern: /^\/admin\/purchase-orders\/[0-9a-f-]{36}\/approve$/ },
  { method: "POST", pattern: /^\/admin\/delivery-proofs$/ },
  { method: "GET", pattern: /^\/admin\/ads$/ },
  { method: "PATCH", pattern: /^\/admin\/ads\/providers\/[a-z_]+$/ },
  { method: "PATCH", pattern: /^\/admin\/ads\/placements\/[a-z_]+$/ },
  { method: "POST", pattern: /^\/admin\/ads\/revenue$/ },
  { method: "GET", pattern: /^\/admin\/audit-logs$/ },
  { method: "GET", pattern: /^\/admin\/security-events$/ },
  { method: "POST", pattern: /^\/admin\/staff\/[0-9a-f-]{36}\/roles$/ },
  { method: "GET", pattern: /^\/admin\/settings$/ },
  { method: "PATCH", pattern: /^\/admin\/settings\/[a-z_]+$/ },
];

const MAX_BFF_BODY_BYTES = 1024 * 1024; // 1 MiB cap for JSON BFF calls

function isSameOrigin(req: NextRequest): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite === "cross-site") {
    return false;
  }
  const origin = req.headers.get("origin");
  if (!origin) {
    return true;
  }
  try {
    const parsedOrigin = new URL(origin);
    const reqHost = req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host;
    return parsedOrigin.host.toLowerCase() === reqHost.toLowerCase();
  } catch {
    return false;
  }
}

async function handle(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  if (path.some((seg) => !seg || seg === "." || seg === ".." || seg.includes("\\") || seg.includes("%"))) {
    return NextResponse.json({ error: "bad_request", message: "Invalid request path." }, { status: 400 });
  }
  const subPath = `/${path.join("/")}`;
  const isAllowed = ALLOWLIST.some((r) => r.method === req.method && r.pattern.test(subPath));
  if (!isAllowed) {
    return NextResponse.json({ error: "not_found", message: "Endpoint not available." }, { status: 404 });
  }

  const isMutating = req.method !== "GET" && req.method !== "HEAD";
  if (isMutating && !isSameOrigin(req)) {
    return NextResponse.json({ error: "csrf_origin_rejected", message: "Request origin is not permitted." }, { status: 403 });
  }

  const targetUrl = `${getBackendBaseUrl()}/api/v1${subPath}${req.nextUrl.search}`;
  const headers = new Headers();
  const cookie = req.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  const origin = req.headers.get("origin");
  if (origin) headers.set("origin", origin);
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const clientIp = forwardedFor.split(",")[0]?.trim();
    if (clientIp) headers.set("x-forwarded-for", clientIp);
  }
  const internalSecret = process.env.INTERNAL_BFF_SECRET;
  if (internalSecret && internalSecret.length >= 24) {
    headers.set("x-internal-bff-secret", internalSecret);
  }
  headers.set("accept", req.headers.get("accept") || "application/json");

  const init: RequestInit = {
    method: req.method,
    headers,
    cache: "no-store",
  };
  if (isMutating) {
    const contentLen = Number(req.headers.get("content-length") || "0");
    if (Number.isFinite(contentLen) && contentLen > MAX_BFF_BODY_BYTES) {
      return NextResponse.json({ error: "payload_too_large", message: "Request body exceeds limit." }, { status: 413 });
    }
    const buf = await req.arrayBuffer();
    if (buf.byteLength > MAX_BFF_BODY_BYTES) {
      return NextResponse.json({ error: "payload_too_large", message: "Request body exceeds limit." }, { status: 413 });
    }
    init.body = buf;
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const body = await upstream.arrayBuffer();
    const res = new NextResponse(body, { status: upstream.status });
    const upType = upstream.headers.get("content-type");
    if (upType) res.headers.set("content-type", upType);
    const upDisp = upstream.headers.get("content-disposition");
    if (upDisp) res.headers.set("content-disposition", upDisp);
    res.headers.set("cache-control", "no-store");
    res.headers.set("x-content-type-options", "nosniff");

    const setCookies = upstream.headers.getSetCookie?.() ?? [];
    for (const sc of setCookies) {
      res.headers.append("set-cookie", sc);
    }
    return res;
  } catch {
    return NextResponse.json(
      { error: "backend_unavailable", message: "Service is temporarily unreachable." },
      { status: 503 },
    );
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
