import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/auth/audit";
import { generateOpaqueToken, sha256Hex } from "@/lib/auth/password";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateApiKeySchema = z.strictObject({
  name: z.string().trim().min(2, "Açar adı ən azı 2 simvol olmalıdır").max(80),
});

export async function GET(req: Request): Promise<NextResponse> {
  try {
    const session = await requireSession(req);
    const db = await getDb();
    const t = getTables();

    const rows = await db
      .select({
        id: t.agencyApiKeys.id,
        name: t.agencyApiKeys.name,
        keyPrefix: t.agencyApiKeys.keyPrefix,
        lastUsedAt: t.agencyApiKeys.lastUsedAt,
        revokedAt: t.agencyApiKeys.revokedAt,
        createdAt: t.agencyApiKeys.createdAt,
      })
      .from(t.agencyApiKeys)
      .where(eq(t.agencyApiKeys.userId, session.userId))
      .orderBy(desc(t.agencyApiKeys.createdAt));

    return noStoreJson({
      keys: rows.map((r) => ({
        id: r.id,
        name: r.name,
        keyPrefix: r.keyPrefix,
        lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
        revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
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
    if (session.planTier !== "AGENCY" && session.role !== "ADMIN") {
      return NextResponse.json(
        {
          error: "API açarları yalnız Agentlik (AGENCY) paketi üçün əlçatandır",
          code: "FORBIDDEN",
        },
        { status: 403 },
      );
    }

    const parsed = await parseStrictJson(req, CreateApiKeySchema);
    if (!parsed.ok) return parsed.response;

    const rawKey = `mk_live_${generateOpaqueToken(24)}`;
    const keyHash = sha256Hex(rawKey);
    const keyPrefix = rawKey.slice(0, 14);
    const id = crypto.randomUUID();
    const now = new Date();

    const db = await getDb();
    const t = getTables();

    await db.transaction(async (tx) => {
      await tx.insert(t.agencyApiKeys).values({
        id,
        userId: session.userId,
        name: parsed.data.name,
        keyHash,
        keyPrefix,
        lastUsedAt: null,
        revokedAt: null,
        createdAt: now,
      });

      await writeAuditLog(
        {
          actorUserId: session.userId,
          actorEmail: session.email,
          action: "billing.api_key_created",
          entityType: "agency_api_key",
          entityId: id,
          details: { name: parsed.data.name, keyPrefix },
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    return noStoreJson(
      {
        id,
        name: parsed.data.name,
        keyPrefix,
        apiKey: rawKey,
        createdAt: now.toISOString(),
      },
      { status: 201 },
    );
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
