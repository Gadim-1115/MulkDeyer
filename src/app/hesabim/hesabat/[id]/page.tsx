import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ReportOwnerActions } from "@/components/account/ReportOwnerActions";
import { ValuationReportView } from "@/components/valuation/ValuationReportView";
import {
  findValuationById,
  stripInternalKeys,
} from "@/lib/account/valuation-access";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getDb, getTables } from "@/lib/db";
import type { ValuationInput, ValuationResult } from "@/types/valuation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Qiymətləndirmə hesabatı — MülkDəyər" };

export default async function AccountReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requirePageSession(`/hesabim/hesabat/${id}`);
  const row = await findValuationById(id);

  // Strict IDOR protection (Check #2): only owner or ADMIN may view; everyone else receives 404.
  if (!row || (row.userId !== session.userId && session.role !== "ADMIN")) {
    notFound();
  }

  const db = await getDb();
  const t = getTables();
  const fav = await db
    .select({ id: t.favorites.id })
    .from(t.favorites)
    .where(and(eq(t.favorites.userId, session.userId), eq(t.favorites.valuationId, row.id)))
    .limit(1);

  const activeShareToken = row.shareToken && !row.shareRevokedAt ? row.shareToken : null;
  const cleanResult = stripInternalKeys(row.resultPayload) as unknown as ValuationResult;
  const cleanInput = stripInternalKeys(row.inputPayload) as unknown as ValuationInput;

  return (
    <div className="space-y-6">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">Qiymətləndirmə hesabatı</h2>
      </div>

      <ReportOwnerActions
        valuationId={row.id}
        initialShareToken={activeShareToken}
        initialIsFavorite={fav.length > 0}
      />

      <ValuationReportView
        result={cleanResult}
        input={cleanInput}
        valuationId={row.id}
        shareToken={activeShareToken}
      />

      <p className="print:hidden text-right text-xs text-slate-500">
        Yaradılma tarixi:{" "}
        {row.createdAt.toLocaleDateString("az-AZ", {
          year: "numeric",
          month: "long",
          day: "numeric",
        })}
      </p>
    </div>
  );
}
