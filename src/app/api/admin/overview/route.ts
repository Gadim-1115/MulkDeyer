import { desc, eq, gte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    await ensureSeeded();

    const db = await getDb();
    const t = getTables();
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      usersCount,
      activeUsersCount,
      valuationsCount,
      recentValuationsCount,
      benchmarksCount,
      comparablesCount,
      paymentsStats,
      activePromosCount,
      recentAuditRows,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(t.users),
      db
        .select({ count: sql<number>`count(*)` })
        .from(t.users)
        .where(eq(t.users.isActive, true)),
      db.select({ count: sql<number>`count(*)` }).from(t.valuations),
      db
        .select({ count: sql<number>`count(*)` })
        .from(t.valuations)
        .where(gte(t.valuations.createdAt, sevenDaysAgo)),
      db.select({ count: sql<number>`count(*)` }).from(t.districtBenchmarks),
      db.select({ count: sql<number>`count(*)` }).from(t.comparableListings),
      db
        .select({
          totalCount: sql<number>`count(*)`,
          succeededRevenueAzn: sql<number>`coalesce(sum(case when ${t.paymentIntents.status} = 'succeeded' then ${t.paymentIntents.finalAmountAzn} else 0 end), 0)`,
        })
        .from(t.paymentIntents),
      db
        .select({ count: sql<number>`count(*)` })
        .from(t.promoCodes)
        .where(eq(t.promoCodes.isActive, true)),
      db
        .select()
        .from(t.auditLogs)
        .orderBy(desc(t.auditLogs.createdAt))
        .limit(8),
    ]);

    return noStoreJson({
      kpis: {
        totalUsers: Number(usersCount[0]?.count ?? 0),
        activeUsers: Number(activeUsersCount[0]?.count ?? 0),
        totalValuations: Number(valuationsCount[0]?.count ?? 0),
        recentValuations7d: Number(recentValuationsCount[0]?.count ?? 0),
        totalBenchmarks: Number(benchmarksCount[0]?.count ?? 0),
        totalComparables: Number(comparablesCount[0]?.count ?? 0),
        totalPayments: Number(paymentsStats[0]?.totalCount ?? 0),
        succeededRevenueAzn: Number(paymentsStats[0]?.succeededRevenueAzn ?? 0),
        activePromos: Number(activePromosCount[0]?.count ?? 0),
      },
      recentAuditLogs: recentAuditRows.map((r) => ({
        id: r.id,
        actorEmail: r.actorEmail,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
