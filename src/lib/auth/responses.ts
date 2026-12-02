import "server-only";
import { NextResponse } from "next/server";
import { rateLimitHeaders, type RateLimitResult } from "@/lib/auth/rate-limit";

export function rateLimitedResponse(result: RateLimitResult, message?: string): NextResponse {
  return NextResponse.json(
    {
      error:
        message ??
        "Çox sayda cəhd edildi. Zəhmət olmasa bir az gözləyib yenidən cəhd edin.",
      code: "RATE_LIMITED",
    },
    { status: 429, headers: rateLimitHeaders(result) },
  );
}

export function noStoreJson(body: unknown, init?: ResponseInit): NextResponse {
  const res = NextResponse.json(body, init);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
