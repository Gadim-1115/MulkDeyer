import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { BenchmarksManager, type BenchmarkRowView } from "@/components/admin/BenchmarksManager";
import { requireAdminSessionForPage } from "@/lib/auth/admin-page-guard";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import type { PropertyType } from "@/types/valuation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bazar qiymətləri — Admin" };

const ORDER: Record<PropertyType, number> = {
  yeni_tikili: 0,
  kohne_tikili: 1,
  heyet_evi: 2,
  bag_evi: 3,
  ofis_kommersiya: 4,
};

export default async function AdminBenchmarksPage() {
  const admin = await requireAdminSessionForPage();
  if (!admin) return null;

  await ensureSeeded();
  const db = await getDb();
  const t = getTables();

  const rows = await db
    .select()
    .from(t.districtBenchmarks)
    .orderBy(asc(t.districtBenchmarks.cityNameAz), asc(t.districtBenchmarks.districtNameAz));

  rows.sort((a, b) => (ORDER[a.propertyType] ?? 9) - (ORDER[b.propertyType] ?? 9));

  const initialBenchmarks: BenchmarkRowView[] = rows.map((r) => ({
    id: r.id,
    benchmarkKey: r.benchmarkKey,
    cityNameAz: r.cityNameAz,
    districtNameAz: r.districtNameAz,
    microDistrictNameAz: r.microDistrictNameAz,
    propertyType: r.propertyType,
    basePricePerSqmAzn: r.basePricePerSqmAzn,
    landPricePerSotAzn: r.landPricePerSotAzn,
    isActive: r.isActive,
  }));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Bazar qiymətləri (İndekslər)</h2>
        <p className="text-xs text-slate-500">
          Bakı və regionlar üzrə baza 1 m² və torpaq (sot) qiymətlərini canlı kalibrləyin.
        </p>
      </div>
      <BenchmarksManager initialBenchmarks={initialBenchmarks} />
    </div>
  );
}
