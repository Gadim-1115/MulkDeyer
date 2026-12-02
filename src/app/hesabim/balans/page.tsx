import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { BalanceClient } from "@/components/account/BalanceClient";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getDb, getTables } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Balans və paket — MülkDəyər" };

export default async function BalancePage() {
  const session = await requirePageSession("/hesabim/balans");
  const db = await getDb();
  const t = getTables();

  const [ledgerRows, intentRows, apiKeyRows] = await Promise.all([
    db
      .select({
        id: t.creditLedger.id,
        delta: t.creditLedger.delta,
        balanceAfter: t.creditLedger.balanceAfter,
        reason: t.creditLedger.reason,
        createdAt: t.creditLedger.createdAt,
      })
      .from(t.creditLedger)
      .where(eq(t.creditLedger.userId, session.userId))
      .orderBy(desc(t.creditLedger.createdAt))
      .limit(50),
    db
      .select({
        id: t.paymentIntents.id,
        planCode: t.paymentIntents.planCode,
        billingCycle: t.paymentIntents.billingCycle,
        finalAmountAzn: t.paymentIntents.finalAmountAzn,
        creditsToGrant: t.paymentIntents.creditsToGrant,
        status: t.paymentIntents.status,
        createdAt: t.paymentIntents.createdAt,
      })
      .from(t.paymentIntents)
      .where(eq(t.paymentIntents.userId, session.userId))
      .orderBy(desc(t.paymentIntents.createdAt))
      .limit(20),
    db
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
      .orderBy(desc(t.agencyApiKeys.createdAt)),
  ]);

  return (
    <BalanceClient
      planTier={session.planTier}
      role={session.role}
      initialCredits={session.credits}
      ledger={ledgerRows.map((r) => ({
        id: r.id,
        delta: r.delta,
        balanceAfter: r.balanceAfter,
        reason: r.reason,
        createdAt: r.createdAt.toISOString(),
      }))}
      intents={intentRows.map((it) => ({
        id: it.id,
        planCode: it.planCode,
        billingCycle: it.billingCycle,
        finalAmountAzn: it.finalAmountAzn,
        creditsToGrant: it.creditsToGrant,
        status: it.status,
        createdAt: it.createdAt.toISOString(),
      }))}
      initialApiKeys={apiKeyRows.map((k) => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
        revokedAt: k.revokedAt ? k.revokedAt.toISOString() : null,
        createdAt: k.createdAt.toISOString(),
      }))}
    />
  );
}
