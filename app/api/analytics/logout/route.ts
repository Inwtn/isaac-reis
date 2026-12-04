import { NextRequest, NextResponse } from "next/server";
import { analyticsCookie, sameOrigin } from "@/src/lib/analytics-auth";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(analyticsCookie, "", { path: "/api/analytics", maxAge: 0 });
  return response;
}
