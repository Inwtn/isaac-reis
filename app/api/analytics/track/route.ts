import { NextRequest, NextResponse } from "next/server";
import { analyticsConfigured, recordView } from "@/src/lib/analytics";
import { sameOrigin } from "@/src/lib/analytics-auth";

export const runtime = "nodejs";

function place(request: NextRequest) {
  const country = request.headers.get("x-vercel-ip-country")?.toUpperCase();
  const rawCity = request.headers.get("x-vercel-ip-city") || "";
  let city = "";
  try { city = decodeURIComponent(rawCity).replace(/[\x00-\x1f]/g, "").slice(0, 64); } catch { /* Location remains unknown. */ }
  const region = country && /^[A-Z]{2}$/.test(country) ? country : "Unknown";
  return { country: region, city: city ? `${city}, ${region}` : region };
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  if (!analyticsConfigured()) return new NextResponse(null, { status: 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return new NextResponse(null, { status: 400 }); }
  if (!body || typeof body !== "object") return new NextResponse(null, { status: 400 });
  const { session, path, source } = body as Record<string, unknown>;
  if (typeof session !== "string" || !/^[a-f0-9-]{36}$/.test(session) ||
      typeof path !== "string" || !/^\/[a-z0-9/.-]{0,119}$/.test(path) || path.startsWith("/api/") ||
      typeof source !== "string" || source.length > 120) return new NextResponse(null, { status: 400 });
  const location = place(request);
  const referrer = /^(direct|[a-z0-9.-]+)$/i.test(source) ? source.toLowerCase() : "other";
  try {
    await recordView({ session, path, source: referrer, ...location });
    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
