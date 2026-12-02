import type { Metadata } from "next";
import Link from "next/link";
import { getAdminOverviewStats } from "@/lib/admin/overview";
import { requireAdminSessionForPage } from "@/lib/auth/admin-page-guard";
import { formatAzn } from "@/lib/valuation/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "İdarəetmə paneli — MülkDəyər" };

export default async function AdminOverviewPage() {
  const admin = await requireAdminSessionForPage();
  if (!admin) return null;

  const stats = await getAdminOverviewStats();

  const kpis = [
    {
      label: "İstifadəçilər",
      value: String(stats.totalUsers),
      href: "/admin/istifadeciler",
    },
    {
      label: "Qiymətləndirmələr (Son 7 gün)",
      value: `${stats.totalValuations} (${stats.recentValuations7d})`,
      href: "/admin/audit-jurnali",
    },
    {
      label: "Bazar qiymətləri (İndekslər)",
      value: String(stats.totalBenchmarks),
      href: "/admin/bazar-qiymetleri",
    },
    {
      label: "Müqayisəli elanlar",
      value: String(stats.totalComparables),
      href: "/admin/muqayiseli-elanlar",
    },
    {
      label: "Ödənişlər və Gəlir",
      value: `${stats.totalPayments} · ${formatAzn(stats.revenueAzn)}`,
      href: "/admin/monetizasiya",
    },
    {
      label: "Aktiv promolar",
      value: String(stats.activePromos),
      href: "/admin/monetizasiya",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => (
          <Link
            key={kpi.label}
            href={kpi.href}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300"
          >
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">
              {kpi.value}
            </p>
          </Link>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Son audit qeydləri</h2>
          <Link
            href="/admin/audit-jurnali"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Hamısına bax →
          </Link>
        </div>

        {stats.recentLogs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Hələ audit qeydi yoxdur.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Tarix</th>
                  <th className="px-3 py-2.5">İcraçı</th>
                  <th className="px-3 py-2.5">Əməliyyat</th>
                  <th className="px-3 py-2.5">Obyekt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.recentLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                      {log.createdAt.toLocaleString("az-AZ")}
                    </td>
                    <td className="px-3 py-2 text-slate-800">{log.actorEmail ?? "sistem"}</td>
                    <td className="px-3 py-2 font-mono text-slate-900">{log.action}</td>
                    <td className="px-3 py-2 text-slate-600">{log.entityType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
