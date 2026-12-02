import { Camera, CheckCircle2, AlertTriangle } from "lucide-react";
import { REPAIR_LEVEL_LABELS_AZ } from "@/lib/valuation/format";
import type { PhotoAnalysisSummary, RepairLevel } from "@/types/valuation";

interface PhotoAnalysisCardProps {
  photoAnalysis: PhotoAnalysisSummary;
  declaredRepairLevel: RepairLevel;
  photoIds?: string[];
  shareToken?: string | null;
}

export function PhotoAnalysisCard({
  photoAnalysis,
  declaredRepairLevel,
  photoIds = [],
  shareToken,
}: PhotoAnalysisCardProps) {
  const isConsistent = photoAnalysis.repairLevel === declaredRepairLevel;

  return (
    <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <Camera className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              İnteryer Fotolarının Təhlili
            </h3>
            <p className="text-xs text-slate-500">
              Yüklənmiş {photoAnalysis.photoCount} foto üzrə avtomatik təmir və
              mebel analizi
            </p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          Foto analizi
        </span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-xs text-slate-500">Aşkarlanan təmir səviyyəsi</p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {REPAIR_LEVEL_LABELS_AZ[photoAnalysis.repairLevel]}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-xs text-slate-500">İnteryer balı</p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {Math.round(photoAnalysis.repairScore)}/100
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-xs text-slate-500">Uyğunluq statusu</p>
          <p
            className={`mt-1 inline-flex items-center gap-1.5 text-sm font-bold ${
              isConsistent ? "text-emerald-700" : "text-amber-700"
            }`}
          >
            {isConsistent ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Elanla uyğundur
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4" />
                Fərq aşkarlandı
              </>
            )}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-3.5">
          <p className="text-xs text-slate-500">Təhlil mənbəyi</p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {photoAnalysis.engineLabelAz ??
              (photoAnalysis.source === "ai_vision"
                ? "AI Vision"
                : "Piksel analizi")}
          </p>
        </div>
      </div>

      {photoAnalysis.notesAz.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Foto əsasında qeydlər
          </h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
            {photoAnalysis.notesAz.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {photoIds.length > 0 && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photoIds.map((pid, idx) => {
            const src = `/api/uploads/${encodeURIComponent(pid)}${
              shareToken ? `?shareToken=${encodeURIComponent(shareToken)}` : ""
            }`;
            return (
              <div
                key={pid}
                className="aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`İnteryer fotosu ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
