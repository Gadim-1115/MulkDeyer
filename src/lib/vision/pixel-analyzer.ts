import "server-only";
import sharp from "sharp";
import type { PixelMetrics, RepairLevel } from "@/types/valuation";

export interface ExtendedPixelMetrics extends PixelMetrics {
  shadowClippingRatio: number;
  highlightClippingRatio: number;
  dynamicRange: number;
  highFreqNoiseRatio: number;
  colorHarmony: number;
}

export interface SinglePhotoAnalysis {
  metrics: ExtendedPixelMetrics;
  inferredRepairLevel: RepairLevel;
  inferredRepairScore: number;
  detectedFurniturePresent: boolean;
  notesAz: string[];
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export async function analyzeSinglePhotoPixels(
  imageBuffer: Buffer,
): Promise<SinglePhotoAnalysis> {
  const width = 160;
  const height = 160;
  const { data } = await sharp(imageBuffer)
    .resize(width, height, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const totalPixels = width * height;
  const lum = new Float64Array(totalPixels);
  const hist = new Int32Array(256);

  const blockSums = new Float64Array(16);
  const blockCounts = new Int32Array(16);

  let sumY = 0;
  let sumSat = 0;
  let sumR = 0;
  let sumB = 0;
  let shadowCount = 0;
  let highlightCount = 0;
  let neutralGrayCount = 0;
  let bottomGrayCount = 0;
  let bottomPixelCount = 0;

  for (let y = 0; y < height; y++) {
    const by = Math.min(3, Math.floor(y / 40));
    const inBottomThird = y >= Math.floor((height * 2) / 3);
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const offset = idx * 3;
      const r = data[offset] ?? 0;
      const g = data[offset + 1] ?? 0;
      const b = data[offset + 2] ?? 0;

      const yVal = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lum[idx] = yVal;
      sumY += yVal;

      const bin = clamp(Math.round(yVal), 0, 255);
      hist[bin]++;

      if (yVal < 20) shadowCount++;
      if (yVal > 242) highlightCount++;

      const maxRgb = Math.max(r, g, b);
      const minRgb = Math.min(r, g, b);
      const sat = maxRgb === 0 ? 0 : (maxRgb - minRgb) / maxRgb;
      sumSat += sat;
      sumR += r;
      sumB += b;

      const isNeutralGray =
        maxRgb - minRgb <= 20 && yVal >= 45 && yVal <= 215;
      if (isNeutralGray) {
        neutralGrayCount++;
      }
      if (inBottomThird) {
        bottomPixelCount++;
        if (isNeutralGray) {
          bottomGrayCount++;
        }
      }

      const bx = Math.min(3, Math.floor(x / 40));
      const blockIdx = by * 4 + bx;
      blockSums[blockIdx] += yVal;
      blockCounts[blockIdx]++;
    }
  }

  const grayPixelRatio = neutralGrayCount / totalPixels;
  const bottomGrayRatio =
    bottomPixelCount > 0 ? bottomGrayCount / bottomPixelCount : 0;

  const meanLuminance = sumY / totalPixels;

  let sqDiffSum = 0;
  for (let i = 0; i < totalPixels; i++) {
    const d = lum[i] - meanLuminance;
    sqDiffSum += d * d;
  }
  const contrastStdDev = Math.sqrt(sqDiffSum / totalPixels);

  let p05 = 0;
  let p95 = 255;
  let cum = 0;
  const target05 = totalPixels * 0.05;
  const target95 = totalPixels * 0.95;
  let found05 = false;
  for (let b = 0; b < 256; b++) {
    cum += hist[b];
    if (!found05 && cum >= target05) {
      p05 = b;
      found05 = true;
    }
    if (cum >= target95) {
      p95 = b;
      break;
    }
  }
  const dynamicRange = Math.max(0, p95 - p05);

  // 3x3 Sobel + Laplacian over interior pixels
  let gradSum = 0;
  let highFreqNoiseCount = 0;
  const interiorPixels = (width - 2) * (height - 2);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const nw = lum[i - width - 1];
      const n = lum[i - width];
      const ne = lum[i - width + 1];
      const w = lum[i - 1];
      const c = lum[i];
      const e = lum[i + 1];
      const sw = lum[i + width - 1];
      const s = lum[i + width];
      const se = lum[i + width + 1];

      const gx = -nw + ne - 2 * w + 2 * e - sw + se;
      const gy = -nw - 2 * n - ne + sw + 2 * s + se;
      const grad = Math.hypot(gx, gy);
      gradSum += grad;

      const lap = Math.abs(4 * c - n - s - w - e);
      if (lap > 18 && grad < 45) {
        highFreqNoiseCount++;
      }
    }
  }

  const meanGrad = gradSum / interiorPixels;
  const sharpnessScore = clamp(meanGrad / 2.2, 0, 100);
  const highFreqNoiseRatio = clamp(highFreqNoiseCount / interiorPixels, 0, 1);

  const colorSaturation = clamp((sumSat / totalPixels) * 100, 0, 100);
  const meanR = sumR / totalPixels;
  const meanB = sumB / totalPixels;
  const warmthRatio = clamp((meanR - meanB) / 128, -1, 1);

  // Harmony favors pleasant neutral/warm interior finishes and penalizes flat dead gray or garish saturation
  let colorHarmony = 60;
  if (colorSaturation < 4) {
    colorHarmony = 22 + colorSaturation * 4;
  } else if (colorSaturation <= 52) {
    colorHarmony = 68 + clamp((warmthRatio + 0.05) * 60, -15, 28);
  } else {
    colorHarmony = Math.max(25, 78 - (colorSaturation - 52) * 1.1);
  }
  colorHarmony = clamp(colorHarmony, 0, 100);

  // 4x4 block variance
  let blockMeanSum = 0;
  const blockMeans = new Float64Array(16);
  for (let b = 0; b < 16; b++) {
    blockMeans[b] = blockCounts[b] > 0 ? blockSums[b] / blockCounts[b] : meanLuminance;
    blockMeanSum += blockMeans[b];
  }
  const avgBlockMean = blockMeanSum / 16;
  let blockVarSum = 0;
  for (let b = 0; b < 16; b++) {
    const d = blockMeans[b] - avgBlockMean;
    blockVarSum += d * d;
  }
  const spatialVariance = Math.sqrt(blockVarSum / 16);

  const shadowClippingRatio = clamp(shadowCount / totalPixels, 0, 1);
  const highlightClippingRatio = clamp(highlightCount / totalPixels, 0, 1);

  // Composite repair score (0..100)
  const lumNorm =
    meanLuminance < 60
      ? clamp((meanLuminance / 60) * 6, 0, 6)
      : meanLuminance <= 215
        ? 6 + clamp(((meanLuminance - 60) / 155) * 22, 0, 22)
        : Math.max(16, 28 - (meanLuminance - 215) * 0.25);
  const lumScore = clamp(
    lumNorm - (shadowClippingRatio > 0.4 ? (shadowClippingRatio - 0.4) * 15 : 0),
    0,
    28,
  );

  const contrastScore =
    0.55 * clamp(dynamicRange / 150, 0, 1) * 22 +
    0.45 * clamp(contrastStdDev / 55, 0, 1) * 22;

  const surfaceScore =
    clamp(sharpnessScore / 45, 0, 1) * 16 +
    (1 - clamp(highFreqNoiseRatio * 3.5, 0, 1)) * 6;

  const colorScore =
    clamp((warmthRatio + 0.08) / 0.35, 0, 1) * 7 + (colorHarmony / 100) * 7;

  const spatialScore = clamp(spatialVariance / 32, 0, 1) * 14;

  // Penalize raw gray concrete / cinderblock pod-mayak surfaces strongly even in sunlit frames
  const looksLikeRawConcreteFloor =
    bottomGrayRatio > 0.55 && grayPixelRatio > 0.45 && colorSaturation < 22;
  const rawConcretePenalty = looksLikeRawConcreteFloor ? 38 : 0;

  const inferredRepairScore = round1(
    clamp(
      lumScore +
        contrastScore +
        surfaceScore +
        colorScore +
        spatialScore -
        rawConcretePenalty,
      0,
      100,
    ),
  );

  let inferredRepairLevel: RepairLevel;
  if (
    looksLikeRawConcreteFloor ||
    (meanLuminance < 70 && contrastStdDev < 14) ||
    inferredRepairScore < 35
  ) {
    inferredRepairLevel = "temirsiz";
  } else if (inferredRepairScore < 58) {
    inferredRepairLevel = "orta";
  } else if (inferredRepairScore < 78) {
    inferredRepairLevel = "yaxsi";
  } else {
    inferredRepairLevel = "ela_dizayner";
  }

  const detectedFurniturePresent =
    !looksLikeRawConcreteFloor &&
    spatialVariance >= 14 &&
    dynamicRange >= 55 &&
    sharpnessScore >= 10 &&
    meanLuminance >= 70;

  const notesAz: string[] = [];
  if (meanLuminance >= 145) {
    notesAz.push("İnteryer işıqlı və təbii işıqlandırması yüksəkdir.");
  } else if (meanLuminance < 75) {
    notesAz.push("Kadr qaranlıq və aşağı işıqlı səthlər (təmirsiz/xam mühit ehtimalı) göstərir.");
  } else {
    notesAz.push("İnteryer orta işıqlandırma səviyyəsinə malikdir.");
  }

  if (highFreqNoiseRatio > 0.14) {
    notesAz.push("Səthlərdə kobud suvaq/beton teksturası müşahidə olunur.");
  } else if (sharpnessScore >= 18) {
    notesAz.push("Memarlıq xətləri və səth işlənməsi səliqəli görünür.");
  }

  if (detectedFurniturePresent) {
    notesAz.push("Fotoda mebel və interyer əşyalarının mövcudluğu aşkarlandı.");
  } else {
    notesAz.push("Fotoda aydın mebel və ya əşya yerləşimi müşahidə olunmadı.");
  }

  return {
    metrics: {
      meanLuminance: round1(meanLuminance),
      contrastStdDev: round1(contrastStdDev),
      sharpnessScore: round1(sharpnessScore),
      warmthRatio: round3(warmthRatio),
      spatialVariance: round1(spatialVariance),
      colorSaturation: round1(colorSaturation),
      shadowClippingRatio: round3(shadowClippingRatio),
      highlightClippingRatio: round3(highlightClippingRatio),
      dynamicRange: round1(dynamicRange),
      highFreqNoiseRatio: round3(highFreqNoiseRatio),
      colorHarmony: round1(colorHarmony),
    },
    inferredRepairLevel,
    inferredRepairScore,
    detectedFurniturePresent,
    notesAz,
  };
}
