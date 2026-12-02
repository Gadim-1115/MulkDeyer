import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { UUID_REGEX } from "@/lib/account/valuation-access";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { FavoriteUpdateSchema } from "@/lib/security/auth-schemas";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "Seçilmiş tapılmadı", code: "NOT_FOUND" } as const;

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) return NextResponse.json(NOT_FOUND, { status: 404 });

    const parsed = await parseStrictJson(req, FavoriteUpdateSchema);
    if (!parsed.ok) return parsed.response;

    const db = await getDb();
    const t = getTables();
    const updated = await db
      .update(t.favorites)
      .set({ note: parsed.data.note, updatedAt: new Date() })
      .where(and(eq(t.favorites.id, id), eq(t.favorites.userId, session.userId)))
      .returning({ id: t.favorites.id });
    if (updated.length === 0) return NextResponse.json(NOT_FOUND, { status: 404 });

    return noStoreJson({ id, note: parsed.data.note });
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
    if (!UUID_REGEX.test(id)) return NextResponse.json(NOT_FOUND, { status: 404 });

    const db = await getDb();
    const t = getTables();
    const deleted = await db
      .delete(t.favorites)
      .where(and(eq(t.favorites.id, id), eq(t.favorites.userId, session.userId)))
      .returning({ id: t.favorites.id });
    if (deleted.length === 0) return NextResponse.json(NOT_FOUND, { status: 404 });

    return noStoreJson({ ok: true });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
