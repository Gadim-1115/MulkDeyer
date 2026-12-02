import type { Metadata } from "next";
import { ComparablesManager } from "@/components/admin/ComparablesManager";
import { queryAdminComparables } from "@/lib/admin/comparables-query";
import { requireAdminSessionForPage } from "@/lib/auth/admin-page-guard";
import { ensureSeeded } from "@/lib/db/seed";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Müqayisəli elanlar — Admin" };

export default async function AdminComparablesPage() {
  const admin = await requireAdminSessionForPage();
  if (!admin) return null;

  await ensureSeeded();
  const initialData = await queryAdminComparables({ page: 1, pageSize: 50 });

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Müqayisəli elanlar (Oxşar elanlar bazası)
        </h2>
        <p className="text-xs text-slate-500">
          Qiymətləndirmə müqayisəsi üçün portallardan toplanmış real bazar elanlarını axtarın, süzün və idarə edin.
        </p>
      </div>
      <ComparablesManager initialData={initialData} />
    </div>
  );
}
