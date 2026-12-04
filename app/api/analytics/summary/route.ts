import { NextRequest, NextResponse } from "next/server";
import { analyticsConfigured, getSummary } from "@/src/lib/analytics";
import { hasSession } from "@/src/lib/analytics-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!hasSession(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!analyticsConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  try {
    return NextResponse.json(await getSummary(), { headers: { "Cache-Control": "private, no-store" } });
  } catch { return NextResponse.json({ error: "unavailable" }, { status: 503 }); }
}
