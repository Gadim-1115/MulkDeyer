"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/client/api";

export interface FeatureFlagView {
  key: string;
  enabled: boolean;
  descriptionAz: string;
  updatedAt: string;
}

export function FeatureFlagsManager({
  initialFlags,
}: {
  initialFlags: FeatureFlagView[];
}) {
  const router = useRouter();
  const [flags, setFlags] = useState(initialFlags);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggleFlag(flag: FeatureFlagView) {
    setError(null);
    setBusyKey(flag.key);
    const res = await apiJson<{ flag?: FeatureFlagView }>(
      `/api/admin/flags/${encodeURIComponent(flag.key)}`,
      "PATCH",
      { enabled: !flag.enabled },
    );
    setBusyKey(null);

    if (res.ok && res.data.flag) {
      setFlags((prev) =>
        prev.map((f) => (f.key === flag.key ? res.data.flag! : f)),
      );
      router.refresh();
    } else {
      setError(res.data.error ?? "Bayraq yenilənə bilmədi");
    }
  }

  return (
    <div className="space-y-3">
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-sm">
        {flags.map((flag) => (
          <div
            key={flag.key}
            className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
          >
            <div>
              <p className="font-mono text-xs font-bold text-slate-900">{flag.key}</p>
              <p className="mt-0.5 text-xs text-slate-600">{flag.descriptionAz}</p>
            </div>

            <button
              type="button"
              disabled={busyKey === flag.key}
              onClick={() => toggleFlag(flag)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                flag.enabled
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {flag.enabled ? "Aktivdir (Deaktiv et)" : "Deaktivdir (Aktiv et)"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
