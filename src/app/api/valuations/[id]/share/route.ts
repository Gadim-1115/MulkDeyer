import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { findOwnedValuation } from "@/lib/account/valuation-access";
import { generateOpaqueToken } from "@/lib/auth/password";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { getDb, getTables } from "@/lib/db";
import { sameOriginViolation } from "@/lib/security/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "Qiymətləndirmə tapılmadı", code: "NOT_FOUND" } as const;

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const { id } = await context.params;
    const row = await findOwnedValuation(id, session.userId);
    if (!row) return NextResponse.json(NOT_FOUND, { status: 404 });

    const db = await getDb();
    const t = getTables();

    // Re-use an active token so repeated clicks do not rotate a link already handed out.
    let token = row.shareToken && !row.shareRevokedAt ? row.shareToken : null;
    if (!token) {
      token = generateOpaqueToken(24); // 48 hex chars, crypto.randomBytes
      await db
        .update(t.valuations)
        .set({ shareToken: token, shareRevokedAt: null })
        .where(and(eq(t.valuations.id, row.id), eq(t.valuations.userId, session.userId)));
    }

    const base = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
    return noStoreJson({ shareToken: token, shareUrl: `${base}/hesabat/${token}` }, { status: 201 });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const { id } = await context.params;
    const row = await findOwnedValuation(id, session.userId);
    if (!row) return NextResponse.json(NOT_FOUND, { status: 404 });

    const db = await getDb();
    const t = getTables();
    await db
      .update(t.valuations)
      .set({ shareToken: null, shareRevokedAt: new Date() })
      .where(and(eq(t.valuations.id, row.id), eq(t.valuations.userId, session.userId)));

    return noStoreJson({ ok: true });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
