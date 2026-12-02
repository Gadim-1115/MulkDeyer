"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/client/api";
import type { PublicUserDto } from "@/lib/security/sanitize";

export function UsersManager({
  initialUsers,
  currentAdminId,
}: {
  initialUsers: PublicUserDto[];
  currentAdminId: string;
}) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [grantAmounts, setGrantAmounts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function patchUser(id: string, body: Record<string, unknown>, okMessage: string) {
    setError(null);
    setNotice(null);
    setBusyId(id);
    const res = await apiJson<{ user?: PublicUserDto }>(`/api/admin/users/${id}`, "PATCH", body);
    setBusyId(null);

    if (res.ok && res.data.user) {
      setUsers((prev) => prev.map((u) => (u.id === id ? res.data.user! : u)));
      setNotice(okMessage);
      router.refresh();
    } else {
      setError(res.data.error ?? "Əməliyyat uğursuz oldu");
    }
  }

  return (
    <div className="space-y-4">
      {notice ? (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">İstifadəçi</th>
              <th className="px-4 py-3">Rol / Paket</th>
              <th className="px-4 py-3 text-right">Kredit</th>
              <th className="px-4 py-3">Kredit əlavə et</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => {
              const isSelf = u.id === currentAdminId;
              const isBusy = busyId === u.id;
              const grantVal = grantAmounts[u.id] ?? "10";
              return (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{u.fullName}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 font-semibold ${
                        u.role === "ADMIN"
                          ? "bg-slate-900 text-emerald-400"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {u.role}
                    </span>
                    <span className="ml-2 text-slate-500">{u.planTier}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-700">
                    {u.credits}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={grantVal}
                        onChange={(e) =>
                          setGrantAmounts((prev) => ({ ...prev, [u.id]: e.target.value }))
                        }
                        aria-label={`${u.email} üçün kredit`}
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          patchUser(
                            u.id,
                            { grantCredits: Number(grantVal), reason: "Admin panel kredit əlavəsi" },
                            `${u.email} hesabına ${grantVal} kredit əlavə edildi.`,
                          )
                        }
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        Əlavə et
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || isSelf}
                        onClick={() =>
                          patchUser(
                            u.id,
                            { isActive: !u.isActive },
                            u.isActive
                              ? `${u.email} deaktiv edildi.`
                              : `${u.email} aktivləşdirildi.`,
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                          u.isActive
                            ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        }`}
                      >
                        {u.isActive ? "Deaktiv et" : "Aktiv et"}
                      </button>

                      {!isSelf ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            patchUser(
                              u.id,
                              { role: u.role === "ADMIN" ? "USER" : "ADMIN" },
                              `${u.email} rolu yeniləndi.`,
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {u.role === "ADMIN" ? "USER et" : "ADMIN et"}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Siz</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
