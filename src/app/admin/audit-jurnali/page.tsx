import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { requireAdminSessionForPage } from "@/lib/auth/admin-page-guard";
import { getDb, getTables } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Audit jurnalı — Admin" };

export default async function AdminAuditLogsPage() {
  const admin = await requireAdminSessionForPage();
  if (!admin) return null;

  const db = await getDb();
  const t = getTables();

  const logs = await db
    .select()
    .from(t.auditLogs)
    .orderBy(desc(t.auditLogs.createdAt))
    .limit(120);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Audit jurnalı (Dəyişməz qeydlər)</h2>
        <p className="text-xs text-slate-500">
          Bütün kritik təhlükəsizlik və idarəetmə əməliyyatlarının əlavə-olunan (append-only) jurnalı.
        </p>
      </div>

      {logs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Audit jurnalında hələ qeyd yoxdur.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Tarix</th>
                <th className="px-4 py-3">İcraçı</th>
                <th className="px-4 py-3">Əməliyyat</th>
                <th className="px-4 py-3">Obyekt</th>
                <th className="px-4 py-3">Təfərrüatlar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                    {log.createdAt.toLocaleString("az-AZ")}
                  </td>
                  <td className="px-4 py-2.5 text-slate-800">{log.actorEmail ?? "sistem"}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {log.entityType}
                    {log.entityId ? ` (${log.entityId.slice(0, 8)}…)` : ""}
                  </td>
                  <td className="max-w-sm truncate px-4 py-2.5 font-mono text-slate-500">
                    {log.details ? JSON.stringify(log.details) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
