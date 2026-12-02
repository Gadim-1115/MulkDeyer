import type { Metadata } from "next";
import { asc, sql } from "drizzle-orm";
import { CheckCircle2, Database, HardDrive } from "lucide-react";
import {
  FeatureFlagsManager,
  type FeatureFlagView,
} from "@/components/admin/FeatureFlagsManager";
import { requireAdminSessionForPage } from "@/lib/auth/admin-page-guard";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { resolveStorageDir } from "@/lib/uploads/storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sistem — Admin" };

export default async function AdminSystemPage() {
  const admin = await requireAdminSessionForPage();
  if (!admin) return null;

  await ensureSeeded();
  const db = await getDb();
  const t = getTables();

  let dbHealthy = false;
  try {
    await db.select({ one: sql<number>`1` }).from(t.featureFlags).limit(1);
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  let storageReady = false;
  try {
    resolveStorageDir();
    storageReady = true;
  } catch {
    storageReady = false;
  }

  const flagRows = await db
    .select()
    .from(t.featureFlags)
    .orderBy(asc(t.featureFlags.key));

  const initialFlags: FeatureFlagView[] = flagRows.map((f) => ({
    key: f.key,
    enabled: f.enabled,
    descriptionAz: f.descriptionAz,
    updatedAt: f.updatedAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Sistem sağlamlığı və funksional bayraqlar</h2>
        <p className="text-xs text-slate-500">
          Verilənlər bazası bağlantısı, fayl anbarı statusu və platforma bayraqları.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-slate-500">Verilənlər bazası</p>
            <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {dbHealthy ? "Sağlam — Verilənlər bazası aktiv" : "Xəta"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <HardDrive className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-slate-500">Şəkil anbarı (storage/uploads)</p>
            <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {storageReady ? "Sağlam — Aktiv və hazırdır" : "Xəta"}
            </p>
          </div>
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-base font-bold text-slate-900">Funksional bayraqlar (Feature Flags)</h3>
        <FeatureFlagsManager initialFlags={initialFlags} />
      </div>
    </div>
  );
}
