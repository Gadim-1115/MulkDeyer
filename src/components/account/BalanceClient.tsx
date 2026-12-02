"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, Plus, Ticket, Trash2 } from "lucide-react";
import { apiJson } from "@/lib/client/api";
import type { PlanTier, UserRole } from "@/lib/db/types";
import {
  formatAzn,
  formatBakuDate,
  formatBakuDateTime,
} from "@/lib/valuation/format";

export interface LedgerEntryView {
  id: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface PaymentIntentView {
  id: string;
  planCode: PlanTier;
  billingCycle: string;
  finalAmountAzn: number;
  creditsToGrant: number;
  status: string;
  createdAt: string;
}

export interface ApiKeyView {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

const PLAN_LABELS_AZ: Record<PlanTier, string> = {
  FREE: "Pulsuz",
  PRO: "Pro",
  AGENCY: "Agentlik",
};

const REASON_LABELS_AZ: Record<string, string> = {
  welcome_bonus: "Qeydiyyat hədiyyəsi",
  manual_valuation: "Əl ilə qiymətləndirmə",
  url_valuation: "Elan linki ilə təhlil",
  admin_grant: "Admin kredit əlavəsi",
};

function formatReason(reason: string): string {
  if (REASON_LABELS_AZ[reason]) return REASON_LABELS_AZ[reason];
  if (reason.startsWith("promo:")) return `Promo kod (${reason.slice(6)})`;
  if (reason.startsWith("plan_purchase:")) return `Paket ödənişi (${reason.slice(14)})`;
  return reason;
}

export function BalanceClient({
  planTier,
  role,
  initialCredits,
  ledger,
  intents,
  initialApiKeys,
}: {
  planTier: PlanTier;
  role: UserRole;
  initialCredits: number;
  ledger: LedgerEntryView[];
  intents: PaymentIntentView[];
  initialApiKeys: ApiKeyView[];
}) {
  const router = useRouter();
  const [credits, setCredits] = useState(initialCredits);
  const [promoCode, setPromoCode] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoMsg, setPromoMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [apiKeys, setApiKeys] = useState(initialApiKeys);
  const [keyName, setKeyName] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const canUseApiKeys = planTier === "AGENCY" || role === "ADMIN";

  async function handleRedeemPromo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPromoMsg(null);
    setPromoBusy(true);

    const res = await apiJson<{
      creditsGranted?: number;
      remainingCredits?: number;
    }>("/api/billing/promo", "POST", { code: promoCode });
    setPromoBusy(false);

    if (res.ok) {
      if (typeof res.data.remainingCredits === "number") {
        setCredits(res.data.remainingCredits);
      }
      setPromoCode("");
      setPromoMsg({
        kind: "ok",
        text: `Promo kod tətbiq edildi! +${res.data.creditsGranted ?? 0} kredit əlavə olundu.`,
      });
      router.refresh();
    } else {
      setPromoMsg({
        kind: "err",
        text: res.data.error ?? "Promo kod tətbiq edilə bilmədi",
      });
    }
  }

  async function handleCreateApiKey(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setKeyError(null);
    setNewlyCreatedKey(null);
    setKeyBusy(true);

    const res = await apiJson<{
      id: string;
      name: string;
      keyPrefix: string;
      apiKey: string;
      createdAt: string;
    }>("/api/billing/api-keys", "POST", { name: keyName });
    setKeyBusy(false);

    if (res.ok && res.data.apiKey) {
      setNewlyCreatedKey(res.data.apiKey);
      setKeyName("");
      setApiKeys((prev) => [
        {
          id: res.data.id,
          name: res.data.name,
          keyPrefix: res.data.keyPrefix,
          lastUsedAt: null,
          revokedAt: null,
          createdAt: res.data.createdAt,
        },
        ...prev,
      ]);
      router.refresh();
    } else {
      setKeyError(res.data.error ?? "API açarı yaradıla bilmədi");
    }
  }

  async function handleRevokeKey(id: string) {
    setKeyError(null);
    const res = await apiJson(`/api/billing/api-keys/${id}`, "DELETE");
    if (res.ok) {
      setApiKeys((prev) =>
        prev.map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k)),
      );
      router.refresh();
    } else {
      setKeyError(res.data.error ?? "API açarı ləğv edilə bilmədi");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Cari paket</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {PLAN_LABELS_AZ[planTier] ?? planTier}
          </p>
          <Link
            href="/paketler"
            className="mt-2 inline-block text-xs font-semibold text-emerald-700 hover:underline"
          >
            Paketləri müqayisə et →
          </Link>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm">
          <p className="text-xs font-medium text-emerald-800">Mövcud kredit balansı</p>
          <p className="mt-1.5 text-3xl font-extrabold tabular-nums text-emerald-700">
            {role === "ADMIN" ? "Limitsiz" : credits}
          </p>
          <p className="mt-1 text-xs text-emerald-800">
            {role === "ADMIN"
              ? "Admin hesabı — limitsiz test və qiymətləndirmə"
              : "1 qiymətləndirmə = 1 kredit"}
          </p>
        </div>

        <form
          onSubmit={handleRedeemPromo}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <label
            htmlFor="promoCodeInput"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-800"
          >
            <Ticket className="h-4 w-4 text-emerald-600" />
            Promo kod
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="promoCodeInput"
              type="text"
              required
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="Kodunuzu yazın"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={promoBusy}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {promoBusy ? "..." : "Tətbiq et"}
            </button>
          </div>
          {promoMsg ? (
            <p
              role={promoMsg.kind === "err" ? "alert" : "status"}
              className={`mt-2 text-xs font-medium ${
                promoMsg.kind === "err" ? "text-red-700" : "text-emerald-700"
              }`}
            >
              {promoMsg.text}
            </p>
          ) : null}
        </form>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-slate-700" />
            <h2 className="text-lg font-bold text-slate-900">Agentlik API açarları</h2>
          </div>
          {!canUseApiKeys ? (
            <Link
              href="/paketler"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Agentlik paketinə keçin →
            </Link>
          ) : null}
        </div>

        {canUseApiKeys ? (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleCreateApiKey} className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="Açar adı (məs: CRM İnteqrasiya)"
                aria-label="API açarı adı"
                className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={keyBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                Yeni açar yarat
              </button>
            </form>

            {keyError ? (
              <p role="alert" className="text-xs font-medium text-red-700">
                {keyError}
              </p>
            ) : null}

            {newlyCreatedKey ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <p className="font-bold">
                  Yeni API açarınız (yalnız bir dəfə göstərilir — təhlükəsiz yerdə saxlayın):
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 font-mono text-slate-900">
                  <span className="break-all">{newlyCreatedKey}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(newlyCreatedKey);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-sans font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey ? "Kopyalandı" : "Kopyala"}
                  </button>
                </div>
              </div>
            ) : null}

            {apiKeys.length === 0 ? (
              <p className="text-xs text-slate-500">Hələ API açarı yaradılmayıb.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50 text-left font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Ad</th>
                      <th className="px-3 py-2.5">Prefiks</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {apiKeys.map((k) => (
                      <tr key={k.id}>
                        <td className="px-3 py-2.5 font-medium text-slate-900">{k.name}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{k.keyPrefix}…</td>
                        <td className="px-3 py-2.5">
                          {k.revokedAt ? (
                            <span className="text-red-600">Ləğv edilib</span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">Aktiv</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {!k.revokedAt ? (
                            <button
                              type="button"
                              onClick={() => handleRevokeKey(k.id)}
                              className="inline-flex items-center gap-1 text-red-700 hover:underline"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Ləğv et
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-600">
            REST API inteqrasiyası yalnız Agentlik paketi istifadəçiləri üçün aktivdir.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Kredit əməliyyatları tarixçəsi</h2>
        {ledger.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">Hələ kredit əməliyyatı yoxdur.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tarix</th>
                  <th className="px-4 py-3">Səbəb</th>
                  <th className="px-4 py-3 text-right">Dəyişiklik</th>
                  <th className="px-4 py-3 text-right">Qalıq</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">
                      {formatBakuDateTime(row.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">{formatReason(row.reason)}</td>
                    <td
                      className={`whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums ${
                        row.delta > 0 ? "text-emerald-700" : "text-slate-700"
                      }`}
                    >
                      {row.delta > 0 ? `+${row.delta}` : row.delta}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">
                      {row.balanceAfter}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {intents.length > 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Ödəniş sorğuları</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tarix</th>
                  <th className="px-4 py-3">Paket</th>
                  <th className="px-4 py-3 text-right">Məbləğ</th>
                  <th className="px-4 py-3 text-right">Kredit</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {intents.map((it) => (
                  <tr key={it.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">
                      {formatBakuDate(it.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {PLAN_LABELS_AZ[it.planCode] ?? it.planCode} ({it.billingCycle})
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-800">
                      {formatAzn(it.finalAmountAzn)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">
                      +{it.creditsToGrant}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-700">
                      {it.status === "succeeded"
                        ? "Ödənilib"
                        : it.status === "pending"
                          ? "Gözləmədə"
                          : it.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
