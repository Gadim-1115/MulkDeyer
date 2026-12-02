import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpdateFlagSchema = z.strictObject({
  key: z.string().trim().min(2).max(80),
  enabled: z.boolean(),
});

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    await ensureSeeded();

    const db = await getDb();
    const t = getTables();
    const rows = await db
      .select()
      .from(t.featureFlags)
      .orderBy(asc(t.featureFlags.key));

    return noStoreJson({
      flags: rows.map((f) => ({
        id: f.key,
        key: f.key,
        enabled: f.enabled,
        descriptionAz: f.descriptionAz,
        updatedByUserId: f.updatedByUserId,
        updatedAt: f.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

async function handleFlagUpdate(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const admin = await requireAdmin(req);
    await ensureSeeded();

    const parsed = await parseStrictJson(req, UpdateFlagSchema);
    if (!parsed.ok) return parsed.response;

    const db = await getDb();
    const t = getTables();
    const now = new Date();

    const updated = await db
      .update(t.featureFlags)
      .set({
        enabled: parsed.data.enabled,
        updatedByUserId: admin.userId,
        updatedAt: now,
      })
      .where(eq(t.featureFlags.key, parsed.data.key))
      .returning();

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "Sistem bayrağı tapılmadı", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    await writeAuditLog({
      actorUserId: admin.userId,
      actorEmail: admin.email,
      action: "admin.flag_updated",
      entityType: "feature_flag",
      entityId: parsed.data.key,
      details: { enabled: parsed.data.enabled },
      ipAddress: getClientIp(req),
    });

    const f = updated[0];
    return noStoreJson({
      flag: {
        id: f.key,
        key: f.key,
        enabled: f.enabled,
        descriptionAz: f.descriptionAz,
        updatedByUserId: f.updatedByUserId,
        updatedAt: f.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function PATCH(req: Request): Promise<NextResponse> {
  return handleFlagUpdate(req);
}

export async function POST(req: Request): Promise<NextResponse> {
  return handleFlagUpdate(req);
}
