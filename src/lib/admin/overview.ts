import "server-only";
import { desc, eq, gte, sql } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";

export async function getAdminOverviewStats() {
  await ensureSeeded();
  const db = await getDb();
  const t = getTables();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    usersCount,
    valuationsCount,
    recentValuationsCount,
    benchmarksCount,
    comparablesCount,
    paymentsStats,
    activePromosCount,
    recentLogs,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(t.users),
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
        revenue: sql<number>`coalesce(sum(case when ${t.paymentIntents.status} = 'succeeded' then ${t.paymentIntents.finalAmountAzn} else 0 end), 0)`,
      })
      .from(t.paymentIntents),
    db
      .select({ count: sql<number>`count(*)` })
      .from(t.promoCodes)
      .where(eq(t.promoCodes.isActive, true)),
    db.select().from(t.auditLogs).orderBy(desc(t.auditLogs.createdAt)).limit(10),
  ]);

  return {
    totalUsers: Number(usersCount[0]?.count ?? 0),
    totalValuations: Number(valuationsCount[0]?.count ?? 0),
    recentValuations7d: Number(recentValuationsCount[0]?.count ?? 0),
    totalBenchmarks: Number(benchmarksCount[0]?.count ?? 0),
    totalComparables: Number(comparablesCount[0]?.count ?? 0),
    totalPayments: Number(paymentsStats[0]?.totalCount ?? 0),
    revenueAzn: Number(paymentsStats[0]?.revenue ?? 0),
    activePromos: Number(activePromosCount[0]?.count ?? 0),
    recentLogs,
  };
}
