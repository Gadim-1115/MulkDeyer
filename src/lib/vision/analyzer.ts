import "server-only";
import { eq } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import { readStoredPhotoBytes } from "@/lib/uploads/storage";
import { analyzePhotosWithAiVision } from "@/lib/vision/ai-vision-adapter";
import { analyzePhotosWithLocalClip } from "@/lib/vision/local-clip-analyzer";
import { analyzeSinglePhotoPixels } from "@/lib/vision/pixel-analyzer";
import type {
  PhotoAnalysisItem,
  PhotoAnalysisSummary,
  PixelMetrics,
  RepairLevel,
} from "@/types/valuation";

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function scoreToRepairLevel(score: number): RepairLevel {
  if (score < 35) return "temirsiz";
  if (score < 58) return "orta";
  if (score < 78) return "yaxsi";
  return "ela_dizayner";
}

async function isVisionAiFlagEnabled(): Promise<boolean> {
  try {
    const db = await getDb();
    const t = getTables();
    const rows = await db
      .select({ enabled: t.featureFlags.enabled })
      .from(t.featureFlags)
      .where(eq(t.featureFlags.key, "ENABLE_VISION_AI"))
      .limit(1);
    return rows.length > 0 ? rows[0].enabled : true;
  } catch {
    return true;
  }
}

export async function analyzePhotos(
  photoRecords: Array<{
    id: string;
    storageKey: string;
    pixelMetrics: PixelMetrics | null;
    inferredRepairLevel: RepairLevel | null;
    inferredRepairScore: number | null;
    detectedFurniture: boolean | null;
  }>,
  options?: { allowAiVision?: boolean; propertyTypeLabelAz?: string },
): Promise<PhotoAnalysisSummary | null> {
  if (photoRecords.length === 0) {
    return null;
  }

  const perPhoto: PhotoAnalysisItem[] = [];
  const rawBuffers: Buffer[] = [];
  const collectedNotes = new Set<string>();

  for (const rec of photoRecords) {
    let metrics = rec.pixelMetrics;
    let repairLevel = rec.inferredRepairLevel;
    let repairScore = rec.inferredRepairScore;
    let detectedFurniture = rec.detectedFurniture;

    if (
      !metrics ||
      !repairLevel ||
      repairScore === null ||
      detectedFurniture === null
    ) {
      try {
        const bytes = await readStoredPhotoBytes(rec.storageKey);
        rawBuffers.push(bytes);
        const analysis = await analyzeSinglePhotoPixels(bytes);
        metrics = analysis.metrics;
        repairLevel = analysis.inferredRepairLevel;
        repairScore = analysis.inferredRepairScore;
        detectedFurniture = analysis.detectedFurniturePresent;
        for (const n of analysis.notesAz) collectedNotes.add(n);
      } catch {
        continue;
      }
    } else {
      if (metrics.meanLuminance >= 145) {
        collectedNotes.add("İnteryer işıqlı və təbii işıqlandırması yüksəkdir.");
      } else if (metrics.meanLuminance < 75) {
        collectedNotes.add("Kadr qaranlıq və aşağı işıqlı səthlər (təmirsiz/xam mühit ehtimalı) göstərir.");
      }
      if (detectedFurniture) {
        collectedNotes.add("Fotoda mebel və interyer əşyalarının mövcudluğu aşkarlandı.");
      }
    }

    perPhoto.push({
      photoId: rec.id,
      repairLevel,
      repairScore,
      detectedFurniture,
      metrics,
    });
  }

  if (perPhoto.length === 0) {
    return null;
  }

  const avgScore =
    Math.round(
      (perPhoto.reduce((acc, p) => acc + p.repairScore, 0) / perPhoto.length) * 10,
    ) / 10;
  const furnitureVotes = perPhoto.filter((p) => p.detectedFurniture).length;
  const detectedFurniturePresent =
    furnitureVotes >= Math.ceil(perPhoto.length / 2);
  const repairLevel = scoreToRepairLevel(avgScore);
  const heuristicConfidence = Number(
    clamp(0.66 + 0.05 * Math.min(perPhoto.length, 4), 0.66, 0.86).toFixed(2),
  );

  // Optional 3-tier AI Vision augmentation (Cloud LLM -> Local CLIP Vision -> Pixel Heuristic)
  const shouldTryAi =
    options?.allowAiVision !== false && (await isVisionAiFlagEnabled());
  if (shouldTryAi) {
    if (rawBuffers.length === 0) {
      for (const rec of photoRecords.slice(0, 12)) {
        try {
          rawBuffers.push(await readStoredPhotoBytes(rec.storageKey));
        } catch {
          // ignore missing file
        }
      }
    }

    const cloudAi = await analyzePhotosWithAiVision(rawBuffers, {
      propertyTypeLabelAz: options?.propertyTypeLabelAz,
    });
    if (cloudAi) {
      const aiWeight = cloudAi.confidence >= 0.7 ? 0.85 : 0.7;
      const blendedScore =
        Math.round((aiWeight * cloudAi.repairScore + (1 - aiWeight) * avgScore) * 10) / 10;
      const blendedLevel = scoreToRepairLevel(blendedScore);
      const mergedNotes = Array.from(
        new Set([...cloudAi.notesAz, ...Array.from(collectedNotes)]),
      ).slice(0, 5);
      return {
        photoCount: perPhoto.length,
        repairLevel: blendedLevel,
        repairScore: blendedScore,
        detectedFurniturePresent: cloudAi.detectedFurniturePresent,
        confidence: Number(
          clamp(Math.max(heuristicConfidence, cloudAi.confidence), 0.5, 0.95).toFixed(2),
        ),
        source: "ai_vision",
        engineLabelAz: "Cloud AI Vision",
        notesAz: mergedNotes,
        perPhoto,
      };
    }

    const clipAi = await analyzePhotosWithLocalClip(rawBuffers);
    if (clipAi) {
      const clipNotes = Array.from(
        new Set([...clipAi.notesAz, ...Array.from(collectedNotes)]),
      ).slice(0, 5);
      return {
        photoCount: perPhoto.length,
        repairLevel: clipAi.repairLevel,
        repairScore: clipAi.repairScore,
        detectedFurniturePresent: clipAi.detectedFurniturePresent,
        confidence: clipAi.confidence,
        source: "ai_vision",
        engineLabelAz: clipAi.engineLabelAz,
        exteriorSkippedCount: clipAi.exteriorSkippedCount,
        notesAz: clipNotes,
        perPhoto,
      };
    }
  }

  return {
    photoCount: perPhoto.length,
    repairLevel,
    repairScore: avgScore,
    detectedFurniturePresent,
    confidence: heuristicConfidence,
    source: "pixel_heuristic",
    engineLabelAz: "Piksel analizi",
    notesAz: Array.from(collectedNotes).slice(0, 4),
    perPhoto,
  };
}
