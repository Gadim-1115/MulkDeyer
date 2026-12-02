"use client";

import { useRef, useState } from "react";
import { AlertCircle, Camera, Loader2, Trash2, Upload } from "lucide-react";
import { REPAIR_LEVEL_LABELS_AZ } from "@/lib/valuation/format";
import type { RepairLevel } from "@/types/valuation";

export interface UploadedPhotoClientItem {
  id: string;
  url: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  inferredRepairLevel: RepairLevel;
  inferredRepairScore: number;
  detectedFurniture: boolean;
}

interface PhotoUploaderProps {
  photos: UploadedPhotoClientItem[];
  onChange: (next: UploadedPhotoClientItem[]) => void;
  maxPhotos?: number;
}

const MAX_BYTES = 5 * 1024 * 1024;

export function PhotoUploader({
  photos,
  onChange,
  maxPhotos = 20,
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setError(null);

    if (photos.length + incoming.length > maxPhotos) {
      setError(`Maksimum ${maxPhotos} interyer fotosu yükləmək olar.`);
      return;
    }

    for (const file of incoming) {
      if (file.size === 0) {
        setError(`"${file.name}" faylı boşdur.`);
        return;
      }
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" faylının ölçüsü maksimum 5 MB ola bilər.`);
        return;
      }
    }

    const formData = new FormData();
    for (const file of incoming) {
      formData.append("photos", file);
    }

    setUploading(true);
    try {
      const res = await fetch("/api/uploads", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json()) as {
        photos?: UploadedPhotoClientItem[];
        error?: string;
      };

      if (!res.ok || !payload.photos) {
        setError(payload.error ?? "Şəkillər yüklənərkən xəta baş verdi.");
        return;
      }

      onChange([...photos, ...payload.photos]);
    } catch {
      setError("Serverlə əlaqə zamanı xəta baş verdi.");
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  function handleRemove(id: string) {
    onChange(photos.filter((p) => p.id !== id));
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) {
            void handleFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
          dragActive
            ? "border-emerald-500 bg-emerald-50/70"
            : "border-slate-300 bg-slate-50/60 hover:border-emerald-400"
        }`}
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Camera className="h-5 w-5" />
          )}
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-800">
          İnteryer fotolarını bura sürükləyin və ya seçin
        </p>
        <p className="mt-1 text-xs text-slate-500">
          JPEG, PNG və ya WebP • Hər fayl max 5 MB • Maksimum {maxPhotos} foto (
          {photos.length}/{maxPhotos} yüklənib)
        </p>

        <div className="mt-4">
          <label
            htmlFor="interiorPhotosInput"
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm ring-1 ring-slate-300 transition-colors hover:bg-emerald-50"
          >
            <Upload className="h-4 w-4" />
            Foto seç
          </label>
          <input
            ref={inputRef}
            id="interiorPhotosInput"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={uploading || photos.length >= maxPhotos}
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleFiles(e.target.files);
              }
            }}
            className="sr-only"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {photos.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={photo.originalName}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-2 p-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-700">
                    {photo.originalName}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {REPAIR_LEVEL_LABELS_AZ[photo.inferredRepairLevel]}
                    </span>
                    {photo.detectedFurniture && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                        Mebel aşkarlandı
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(photo.id)}
                  aria-label="Fotonu sil"
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
