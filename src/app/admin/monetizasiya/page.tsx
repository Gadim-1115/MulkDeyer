import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import {
  MonetizationManager,
  type AdminPaymentIntentView,
  type PromoRowView,
} from "@/components/admin/MonetizationManager";
import { requireAdminSessionForPage } from "@/lib/auth/admin-page-guard";
import { getDb, getTables } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Monetizasiya — Admin" };

export default async function AdminMonetizationPage() {
  const admin = await requireAdminSessionForPage();
  if (!admin) return null;

  const db = await getDb();
  const t = getTables();

  const [promos, intents] = await Promise.all([
    db.select().from(t.promoCodes).orderBy(desc(t.promoCodes.createdAt)),
    db
      .select({
        id: t.paymentIntents.id,
        userEmail: t.users.email,
        planCode: t.paymentIntents.planCode,
        billingCycle: t.paymentIntents.billingCycle,
        finalAmountAzn: t.paymentIntents.finalAmountAzn,
        creditsToGrant: t.paymentIntents.creditsToGrant,
        status: t.paymentIntents.status,
        createdAt: t.paymentIntents.createdAt,
      })
      .from(t.paymentIntents)
      .leftJoin(t.users, eq(t.paymentIntents.userId, t.users.id))
      .orderBy(desc(t.paymentIntents.createdAt))
      .limit(50),
  ]);

  const initialPromos: PromoRowView[] = promos.map((p) => ({
    id: p.id,
    code: p.code,
    type: p.type,
    value: p.value,
    maxUses: p.maxUses,
    usedCount: p.usedCount,
    isActive: p.isActive,
    expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
  }));

  const initialIntents: AdminPaymentIntentView[] = intents.map((it) => ({
    id: it.id,
    userEmail: it.userEmail ?? "-",
    planCode: it.planCode,
    billingCycle: it.billingCycle,
    finalAmountAzn: it.finalAmountAzn,
    creditsToGrant: it.creditsToGrant,
    status: it.status,
    createdAt: it.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Monetizasiya və promo kodlar</h2>
        <p className="text-xs text-slate-500">
          Promo kodlar yaradın və ödəniş niyyətlərinin vəziyyətini izləyin.
        </p>
      </div>
      <MonetizationManager initialPromos={initialPromos} initialIntents={initialIntents} />
    </div>
  );
}
