"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, Heart, Link2Off, Printer, Share2, Trash2 } from "lucide-react";
import { apiJson } from "@/lib/client/api";

export function ReportOwnerActions({
  valuationId,
  initialShareToken,
  initialIsFavorite,
}: {
  valuationId: string;
  initialShareToken: string | null;
  initialIsFavorite: boolean;
}) {
  const router = useRouter();
  const [shareToken, setShareToken] = useState(initialShareToken);
  const [isFavorite, setIsFavorite] = useState(initialIsFavorite);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleShare() {
    setError(null);
    setNotice(null);
    setBusy(true);
    const res = await apiJson<{ shareToken?: string }>(`/api/valuations/${valuationId}/share`, "POST");
    setBusy(false);
    if (res.ok && res.data.shareToken) {
      setShareToken(res.data.shareToken);
      setNotice("Paylaşım linki yaradıldı.");
      router.refresh();
    } else {
      setError(res.data.error ?? "Paylaşım linki yaradıla bilmədi");
    }
  }

  async function handleRevokeShare() {
    setError(null);
    setNotice(null);
    setBusy(true);
    const res = await apiJson(`/api/valuations/${valuationId}/share`, "DELETE");
    setBusy(false);
    if (res.ok) {
      setShareToken(null);
      setNotice("Paylaşım linki ləğv edildi.");
      router.refresh();
    } else {
      setError(res.data.error ?? "Paylaşım ləğv edilə bilmədi");
    }
  }

  async function handleCopy() {
    if (!shareToken) return;
    const url = `${window.location.origin}/hesabat/${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice(`Link: ${url}`);
    }
  }

  async function handleAddFavorite() {
    setError(null);
    setNotice(null);
    setBusy(true);
    const res = await apiJson("/api/account/favorites", "POST", { valuationId });
    setBusy(false);
    if (res.ok) {
      setIsFavorite(true);
      setNotice("Seçilmişlərə əlavə edildi.");
      router.refresh();
    } else {
      setError(res.data.error ?? "Seçilmişlərə əlavə edilə bilmədi");
    }
  }

  async function handleDelete() {
    setError(null);
    setBusy(true);
    const res = await apiJson(`/api/valuations/${valuationId}`, "DELETE");
    setBusy(false);
    if (res.ok) {
      router.replace("/hesabim");
      router.refresh();
    } else {
      setError(res.data.error ?? "Qiymətləndirmə silinə bilmədi");
    }
  }

  return (
    <div className="print:hidden space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Çap et / PDF kimi saxla
          </button>

          <a
            href={`/api/valuations/${valuationId}/export`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            JSON yüklə
          </a>

          {shareToken ? (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Kopyalandı" : "Linki kopyala"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleRevokeShare}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
              >
                <Link2Off className="h-3.5 w-3.5" />
                Paylaşımı ləğv et
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Share2 className="h-3.5 w-3.5" />
              Paylaşım linki yarat
            </button>
          )}

          <button
            type="button"
            disabled={busy || isFavorite}
            onClick={handleAddFavorite}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
            {isFavorite ? "Seçilmişlərdədir" : "Seçilmişlərə əlavə et"}
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleDelete}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Qiymətləndirməni sil
        </button>
      </div>

      {shareToken ? (
        <p className="text-xs text-slate-500">
          Paylaşım ünvanı:{" "}
          <a
            href={`/hesabat/${shareToken}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-emerald-700 underline"
          >
            /hesabat/{shareToken}
          </a>
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="text-xs font-medium text-emerald-700">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
