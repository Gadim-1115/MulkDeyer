import { NextResponse } from "next/server";
import { clearSessionCookie, destroySession } from "@/lib/auth/session";
import { noStoreJson } from "@/lib/auth/responses";
import { sameOriginViolation } from "@/lib/security/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  await destroySession(req);
  return clearSessionCookie(noStoreJson({ ok: true }));
}
