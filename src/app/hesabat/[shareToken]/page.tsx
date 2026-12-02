import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ValuationReportView } from "@/components/valuation/ValuationReportView";
import { findSharedValuation, stripInternalKeys } from "@/lib/account/valuation-access";
import type { ValuationInput, ValuationResult } from "@/types/valuation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Paylaşılan qiymətləndirmə hesabatı — MülkDəyər",
  robots: { index: false },
};

export default async function SharedCertificatePage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;
  const row = await findSharedValuation(shareToken);
  if (!row) {
    notFound();
  }

  const cleanResult = stripInternalKeys(row.resultPayload) as unknown as ValuationResult;
  const cleanInput = stripInternalKeys(row.inputPayload) as unknown as ValuationInput;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            MülkDəyər Sertifikatı
          </p>
          <h1 className="text-xl font-extrabold text-slate-900">
            Paylaşılan qiymətləndirmə hesabatı
          </h1>
          <p className="text-xs text-slate-600">
            Tarix: {row.createdAt.toLocaleDateString("az-AZ")}
          </p>
        </div>
        <Link
          href="/qiymetlendirme/manual"
          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Öz əmlakınızı qiymətləndirin
        </Link>
      </div>

      <ValuationReportView
        result={cleanResult}
        input={cleanInput}
        valuationId={row.id}
        shareToken={shareToken}
      />
    </div>
  );
}
