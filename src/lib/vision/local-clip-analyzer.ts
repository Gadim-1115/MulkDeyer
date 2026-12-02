import "server-only";
import path from "node:path";
import sharp from "sharp";
import type { AiVisionResult } from "@/lib/vision/ai-vision-adapter";
import type { RepairLevel } from "@/types/valuation";

export interface LocalClipAnalysisResult extends AiVisionResult {
  engineLabelAz: string;
  exteriorSkippedCount: number;
}

interface ClipLabelScore {
  label: string;
  score: number;
}

type ClipClassifierFn = (
  image: unknown,
  candidateLabels: string[],
) => Promise<ClipLabelScore[]>;

interface ScenePromptDef {
  prompt: string;
  kind: "exterior" | RepairLevel;
  score: number;
}

const SCENE_PROMPTS: readonly ScenePromptDef[] = [
  {
    prompt:
      "exterior view of a multi-story apartment building facade outdoors, construction crane, blue sky",
    kind: "exterior",
    score: 0,
  },
  {
    prompt:
      "unfinished pod mayak construction apartment interior with bare gray cinder blocks, exposed red bricks, raw concrete floor, no plaster",
    kind: "temirsiz",
    score: 14,
  },
  {
    prompt:
      "empty unrenovated apartment room under construction with bare concrete screed floor and rough unfinished walls",
    kind: "temirsiz",
    score: 24,
  },
  {
    prompt:
      "modest older lived-in apartment interior with simple wallpaper, older flooring, basic renovation",
    kind: "orta",
    score: 48,
  },
  {
    prompt:
      "clean modern renovated apartment interior room with painted walls, finished ceiling, laminate or parquet floor",
    kind: "yaxsi",
    score: 74,
  },
  {
    prompt:
      "luxury designer apartment interior with architectural lighting, marble or herringbone parquet, high-end contemporary finishes",
    kind: "ela_dizayner",
    score: 90,
  },
];

const FURNITURE_PROMPTS = [
  "furnished apartment room containing sofa, bed, table, chairs, wardrobe, or kitchen cabinets",
  "completely empty unfurnished apartment room with bare walls and empty floor",
] as const;

let classifierPromise: Promise<{
  classify: ClipClassifierFn;
  RawImageClass: {
    fromURL?: (url: string) => Promise<unknown>;
    new (data: Uint8ClampedArray, width: number, height: number, channels: 1 | 2 | 3 | 4): unknown;
  };
}> | null = null;

async function getClipClassifier() {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const transformers = await import("@huggingface/transformers");
      transformers.env.cacheDir = path.resolve(
        /*turbopackIgnore: true*/ process.cwd(),
        ".cache",
        "huggingface",
      );
      transformers.env.allowLocalModels = true;
      const pipe = await transformers.pipeline(
        "zero-shot-image-classification",
        "Xenova/clip-vit-base-patch32",
        { dtype: "q8" },
      );
      const classify: ClipClassifierFn = async (image, labels) => {
        const res = await (pipe as unknown as (img: unknown, lbls: string[]) => Promise<ClipLabelScore[]>)(
          image,
          labels,
        );
        return res;
      };
      return {
        classify,
        RawImageClass: transformers.RawImage as unknown as {
          new (
            data: Uint8ClampedArray,
            width: number,
            height: number,
            channels: 1 | 2 | 3 | 4,
          ): unknown;
        },
      };
    })();
  }
  return classifierPromise;
}

function scoreToLevel(score: number): RepairLevel {
  if (score < 35) return "temirsiz";
  if (score < 58) return "orta";
  if (score < 78) return "yaxsi";
  return "ela_dizayner";
}

export async function analyzePhotosWithLocalClip(
  photoBuffers: Buffer[],
): Promise<LocalClipAnalysisResult | null> {
  if (photoBuffers.length === 0) return null;

  if (process.env.DISABLE_LOCAL_CLIP === "true") {
    return null;
  }
  if (
    process.env.NODE_ENV === "test" &&
    process.env.ENABLE_LOCAL_CLIP_IN_TEST !== "true"
  ) {
    return null;
  }

  try {
    const { classify, RawImageClass } = await getClipClassifier();
    const selected = photoBuffers.slice(0, 12);
    const candidateLabels = SCENE_PROMPTS.map((p) => p.prompt);

    let exteriorCount = 0;
    let interiorCount = 0;
    let weightedScoreSum = 0;
    let furnitureYesVotes = 0;
    let confidenceSum = 0;

    for (const buf of selected) {
      try {
        const { data, info } = await sharp(buf)
          .resize(256, 256, { fit: "inside", withoutEnlargement: true })
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });

        const rawImage = new RawImageClass(
          new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
          info.width,
          info.height,
          3,
        );

        const sceneScores = await classify(rawImage, candidateLabels);
        const exteriorProb =
          sceneScores.find((s) => s.label === SCENE_PROMPTS[0].prompt)?.score ??
          0;
        const topScene = sceneScores[0];

        if (
          topScene?.label === SCENE_PROMPTS[0].prompt &&
          exteriorProb >= 0.38
        ) {
          exteriorCount += 1;
          continue;
        }

        // Compute weighted interior repair score across non-exterior classes
        const interiorDefs = SCENE_PROMPTS.filter((p) => p.kind !== "exterior");
        let interiorMass = 0;
        let interiorWeighted = 0;
        let topInteriorProb = 0;

        for (const def of interiorDefs) {
          const p =
            sceneScores.find((s) => s.label === def.prompt)?.score ?? 0;
          interiorMass += p;
          interiorWeighted += p * def.score;
          if (p > topInteriorProb) topInteriorProb = p;
        }

        const photoScore =
          interiorMass > 0.05 ? interiorWeighted / interiorMass : 35;

        // Check furniture presence with CLIP
        const furnScores = await classify(rawImage, [...FURNITURE_PROMPTS]);
        const furnishedProb =
          furnScores.find((s) => s.label === FURNITURE_PROMPTS[0])?.score ?? 0;
        if (furnishedProb >= 0.56) {
          furnitureYesVotes += 1;
        }

        interiorCount += 1;
        weightedScoreSum += photoScore;
        confidenceSum += Math.min(0.92, Math.max(0.55, 0.58 + topInteriorProb * 0.4));
      } catch {
        // Skip unreadable individual frame
      }
    }

    if (interiorCount === 0 && exteriorCount === 0) {
      return null;
    }

    // If ONLY exterior building photos were uploaded, treat cautiously as structural/unverified interior
    const effectiveScore =
      interiorCount > 0
        ? Math.round((weightedScoreSum / interiorCount) * 10) / 10
        : 28;
    const repairLevel = scoreToLevel(effectiveScore);
    const detectedFurniturePresent =
      interiorCount > 0 && furnitureYesVotes >= Math.ceil(interiorCount / 2);

    const avgConf =
      interiorCount > 0
        ? confidenceSum / interiorCount
        : 0.65;
    const multiPhotoBoost = Math.min(0.08, interiorCount * 0.015);
    const confidence = Number(
      Math.min(0.95, Math.max(0.55, avgConf + multiPhotoBoost)).toFixed(2),
    );

    const notesAz: string[] = [];
    if (interiorCount === 0 && exteriorCount > 0) {
      notesAz.push(
        "Yalnız binanın xarici fasad fotoları yüklənib; daxili təmir və mebel təsdiqlənmədi.",
      );
    } else {
      if (repairLevel === "temirsiz") {
        notesAz.push(
          "Neyron şəbəkə (CLIP AI) kadrları təmirsiz / pod mayak (xam beton, suvaqsız divar/kərpic) kimi tanıdı.",
        );
      } else if (repairLevel === "orta") {
        notesAz.push(
          "Neyron şəbəkə (CLIP AI) interyeri orta / yaşayış vəziyyətində təmir kimi qiymətləndirdi.",
        );
      } else if (repairLevel === "yaxsi") {
        notesAz.push(
          "Neyron şəbəkə (CLIP AI) səliqəli müasir təmirli interyer aşkarladı.",
        );
      } else {
        notesAz.push(
          "Neyron şəbəkə (CLIP AI) yüksək səviyyəli dizayner təmiri əlamətləri aşkarladı.",
        );
      }

      if (exteriorCount > 0) {
        notesAz.push(
          `${exteriorCount} ədəd xarici bina/tikinti kadrı daxili təmir hesablamasından kənarlaşdırıldı.`,
        );
      }

      notesAz.push(
        detectedFurniturePresent
          ? "Daxili kadrlarda mebel və yaşayış əşyaları müəyyən edildi."
          : "Daxili kadrlarda əşya və mebel aşkarlanmadı (boş sahə).",
      );
    }

    return {
      repairLevel,
      repairScore: effectiveScore,
      detectedFurniturePresent,
      confidence,
      notesAz,
      engineLabelAz: "Lokal AI (CLIP Vision Transformer)",
      exteriorSkippedCount: exteriorCount,
    };
  } catch {
    classifierPromise = null;
    return null;
  }
}
