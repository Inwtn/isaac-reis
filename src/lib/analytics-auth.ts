import "server-only";
import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export const analyticsCookie = "portfolio_analytics_session";
const sessionSeconds = 12 * 60 * 60;

function secret() { return process.env.ANALYTICS_SESSION_SECRET || ""; }
function sign(value: string) { return createHmac("sha256", secret()).update(value).digest("hex"); }

export function matchesPassword(value: string) {
  const expected = process.env.ANALYTICS_PASSWORD;
  if (!expected || !secret()) return false;
  const a = createHash("sha256").update(value).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function issueSession() {
  const payload = `${Date.now() + sessionSeconds * 1000}.${randomBytes(16).toString("hex")}`;
  return `${payload}.${sign(payload)}`;
}

export function hasSession(request: NextRequest) {
  if (!secret()) return false;
  const cookie = request.cookies.get(analyticsCookie)?.value || "";
  const match = cookie.match(/^(\d+)\.([a-f0-9]{32})\.([a-f0-9]{64})$/);
  if (!match || Number(match[1]) < Date.now()) return false;
  const payload = `${match[1]}.${match[2]}`;
  return timingSafeEqual(Buffer.from(match[3], "hex"), Buffer.from(sign(payload), "hex"));
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === request.nextUrl.origin);
}

export function loginRateKey(request: NextRequest) {
  const ip = request.headers.get("x-vercel-forwarded-for") || request.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";
  return createHmac("sha256", secret()).update(ip).digest("hex").slice(0, 24);
}
