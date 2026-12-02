import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { findOwnedValuation } from "@/lib/account/valuation-access";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { FavoriteCreateSchema } from "@/lib/security/auth-schemas";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FAVORITES_PER_USER = 500;

export async function GET(req: Request): Promise<NextResponse> {
  try {
    const session = await requireSession(req);
    const db = await getDb();
    const t = getTables();

    const rows = await db
      .select({
        id: t.favorites.id,
        valuationId: t.favorites.valuationId,
        note: t.favorites.note,
        createdAt: t.favorites.createdAt,
        updatedAt: t.favorites.updatedAt,
        cityNameAz: t.valuations.cityNameAz,
        districtNameAz: t.valuations.districtNameAz,
        microDistrictNameAz: t.valuations.microDistrictNameAz,
        propertyType: t.valuations.propertyType,
        areaSqm: t.valuations.areaSqm,
        rooms: t.valuations.rooms,
        estimatedPriceAzn: t.valuations.estimatedPriceAzn,
      })
      .from(t.favorites)
      .innerJoin(t.valuations, eq(t.favorites.valuationId, t.valuations.id))
      // Both the favourite and the underlying valuation must belong to the caller (Check #2).
      .where(and(eq(t.favorites.userId, session.userId), eq(t.valuations.userId, session.userId)))
      .orderBy(desc(t.favorites.createdAt));

    return noStoreJson({
      items: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);

    const rl = await checkRateLimit(`account:favorites:${session.userId}`, 60, 15 * 60 * 1000);
    if (!rl.allowed) return rateLimitedResponse(rl);

    const parsed = await parseStrictJson(req, FavoriteCreateSchema);
    if (!parsed.ok) return parsed.response;
    const { valuationId, note } = parsed.data;

    // Only the owner may bookmark a valuation; others get 404 (never reveals existence).
    const valuation = await findOwnedValuation(valuationId, session.userId);
    if (!valuation) {
      return NextResponse.json(
        { error: "Qiymətləndirmə tapılmadı", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    const db = await getDb();
    const t = getTables();
    const now = new Date();

    const existing = await db
      .select({ id: t.favorites.id })
      .from(t.favorites)
      .where(and(eq(t.favorites.userId, session.userId), eq(t.favorites.valuationId, valuationId)))
      .limit(1);

    if (existing[0]) {
      await db
        .update(t.favorites)
        .set({ note: note ?? null, updatedAt: now })
        .where(and(eq(t.favorites.id, existing[0].id), eq(t.favorites.userId, session.userId)));
      return noStoreJson({ id: existing[0].id, valuationId, note: note ?? null }, { status: 200 });
    }

    const count = await db
      .select({ id: t.favorites.id })
      .from(t.favorites)
      .where(eq(t.favorites.userId, session.userId))
      .limit(MAX_FAVORITES_PER_USER + 1);
    if (count.length >= MAX_FAVORITES_PER_USER) {
      return NextResponse.json(
        { error: "Seçilmişlər limiti dolub", code: "LIMIT_REACHED" },
        { status: 400 },
      );
    }

    const id = crypto.randomUUID();
    await db.insert(t.favorites).values({
      id,
      userId: session.userId,
      valuationId,
      note: note ?? null,
      createdAt: now,
      updatedAt: now,
    });
    return noStoreJson({ id, valuationId, note: note ?? null }, { status: 201 });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
