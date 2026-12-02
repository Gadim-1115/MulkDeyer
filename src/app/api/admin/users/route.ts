import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { toUserDto } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);

    const url = new URL(req.url);
    const search = url.searchParams.get("search")?.trim().toLowerCase() || null;

    const db = await getDb();
    const t = getTables();

    const rows = await db
      .select({
        id: t.users.id,
        email: t.users.email,
        fullName: t.users.fullName,
        phone: t.users.phone,
        preferredRegion: t.users.preferredRegion,
        role: t.users.role,
        planTier: t.users.planTier,
        credits: t.users.credits,
        isActive: t.users.isActive,
        createdAt: t.users.createdAt,
      })
      .from(t.users)
      .orderBy(desc(t.users.createdAt));

    const filtered = search
      ? rows.filter((u) =>
          `${u.fullName} ${u.email}`.toLowerCase().includes(search),
        )
      : rows;

    return noStoreJson({ users: filtered.map(toUserDto) });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
