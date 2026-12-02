import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);

    const url = new URL(req.url);
    const limitParam = Number.parseInt(url.searchParams.get("limit") ?? "100", 10);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 250) : 100;

    const db = await getDb();
    const t = getTables();

    const rows = await db
      .select()
      .from(t.auditLogs)
      .orderBy(desc(t.auditLogs.createdAt))
      .limit(limit);

    return noStoreJson({
      logs: rows.map((r) => ({
        id: r.id,
        actorUserId: r.actorUserId,
        actorEmail: r.actorEmail,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        details: r.details,
        ipAddress: r.ipAddress,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

function immutableMethodNotAllowed(): NextResponse {
  return NextResponse.json(
    {
      error: "Audit jurnalı dəyişdirilə və ya silinə bilməz",
      code: "METHOD_NOT_ALLOWED",
    },
    { status: 405 },
  );
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    return immutableMethodNotAllowed();
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function PATCH(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    return immutableMethodNotAllowed();
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function DELETE(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    return immutableMethodNotAllowed();
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
