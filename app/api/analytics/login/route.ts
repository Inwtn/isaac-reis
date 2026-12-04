import { NextRequest, NextResponse } from "next/server";
import { analyticsConfigured, allowLogin } from "@/src/lib/analytics";
import { analyticsCookie, issueSession, loginRateKey, matchesPassword, sameOrigin } from "@/src/lib/analytics-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!analyticsConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid" }, { status: 400 }); }
  const password = body && typeof body === "object" && "password" in body ? (body as { password: unknown }).password : null;
  if (typeof password !== "string" || password.length > 256) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    if (!await allowLogin(loginRateKey(request))) return NextResponse.json({ error: "limited" }, { status: 429 });
  } catch { return NextResponse.json({ error: "unavailable" }, { status: 503 }); }
  if (!matchesPassword(password)) return NextResponse.json({ error: "invalid" }, { status: 401 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(analyticsCookie, issueSession(), {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/api/analytics", maxAge: 12 * 60 * 60,
  });
  return response;
}
