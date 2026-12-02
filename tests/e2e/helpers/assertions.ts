import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { FORBIDDEN_SECRET_PATTERNS } from "../fixtures/test-data";

export interface WaterfallStepDto {
  label?: string;
  labelAz?: string;
  name?: string;
  amountAzn?: number;
  deltaAzn?: number;
  valueAzn?: number;
}

export interface PhotoAnalysisSummaryDto {
  repairLevel: string;
  repairScore: number;
  detectedFurniturePresent: boolean;
  confidence: number;
  source: "pixel_heuristic" | "ai_vision";
  notesAz: string[];
}

export interface FurnitureBreakdownItemDto {
  category: string;
  brandTier?: string;
  condition?: string;
  ageYears?: number;
  quantity?: number;
  itemValueAzn: number;
}

export interface ComparablesSummaryDto {
  compCount: number;
  minPricePerSqm: number;
  medianPricePerSqm: number;
  maxPricePerSqm: number;
  percentilePosition?: number;
  askingVerdict?: string;
  items?: Array<Record<string, unknown>>;
  comparables?: Array<Record<string, unknown>>;
}

export interface MortgageYieldSummaryDto {
  standart?: {
    downPaymentAzn: number;
    loanAmountAzn: number;
    monthlyPaymentAzn: number;
  };
  mida?: {
    downPaymentAzn: number;
    loanAmountAzn: number;
    monthlyPaymentAzn: number;
  };
  monthlyRentAzn?: number;
  annualYieldPct?: number;
  paybackYears?: number;
}

export interface ValuationResultDto {
  id?: string;
  minPriceAzn: number;
  estimatedPriceAzn: number;
  maxPriceAzn: number;
  propertyOnlyAzn: number;
  furnitureValueAzn: number;
  pricePerSqmAzn: number;
  districtAvgPerSqmAzn: number;
  confidenceScore: number;
  confidenceLabel: string;
  waterfall: WaterfallStepDto[];
  photoAnalysis: PhotoAnalysisSummaryDto | null;
  furnitureBreakdown: FurnitureBreakdownItemDto[];
  comparablesSummary: ComparablesSummaryDto | null;
  mortgageYield: MortgageYieldSummaryDto;
  warnings: string[];
}

export function unwrapValuationResult(
  rawBody: Record<string, unknown>,
): ValuationResultDto {
  if (rawBody.result && typeof rawBody.result === "object") {
    return {
      ...(rawBody.result as ValuationResultDto),
      id: (rawBody.id as string | undefined) ?? (rawBody.valuationId as string | undefined),
    };
  }
  if (rawBody.valuation && typeof rawBody.valuation === "object") {
    return rawBody.valuation as ValuationResultDto;
  }
  return rawBody as unknown as ValuationResultDto;
}

export function extractUploadedPhotoId(rawBody: Record<string, unknown>): string {
  if (typeof rawBody.id === "string") return rawBody.id;
  if (
    rawBody.photo &&
    typeof rawBody.photo === "object" &&
    typeof (rawBody.photo as { id?: unknown }).id === "string"
  ) {
    return (rawBody.photo as { id: string }).id;
  }
  if (
    Array.isArray(rawBody.photos) &&
    rawBody.photos[0] &&
    typeof (rawBody.photos[0] as { id?: unknown }).id === "string"
  ) {
    return (rawBody.photos[0] as { id: string }).id;
  }
  if (
    Array.isArray(rawBody.photoIds) &&
    typeof rawBody.photoIds[0] === "string"
  ) {
    return rawBody.photoIds[0];
  }
  throw new Error(`Could not extract photo ID from response: ${JSON.stringify(rawBody)}`);
}

export function assertWaterfallInvariants(result: ValuationResultDto): void {
  expect(Number.isFinite(result.minPriceAzn)).toBe(true);
  expect(Number.isFinite(result.estimatedPriceAzn)).toBe(true);
  expect(Number.isFinite(result.maxPriceAzn)).toBe(true);
  expect(Number.isFinite(result.propertyOnlyAzn)).toBe(true);
  expect(Number.isFinite(result.furnitureValueAzn)).toBe(true);
  expect(Number.isFinite(result.confidenceScore)).toBe(true);

  expect(result.minPriceAzn).toBeGreaterThan(0);
  expect(result.propertyOnlyAzn).toBeGreaterThan(0);
  expect(result.furnitureValueAzn).toBeGreaterThanOrEqual(0);
  expect(result.minPriceAzn).toBeLessThan(result.estimatedPriceAzn);
  expect(result.estimatedPriceAzn).toBeLessThan(result.maxPriceAzn);
  expect(result.confidenceScore).toBeGreaterThanOrEqual(0);
  expect(result.confidenceScore).toBeLessThanOrEqual(100);
  expect(result.confidenceLabel).toMatch(/yüksək|orta|ilkin/i);

  expect(
    Math.abs(
      result.propertyOnlyAzn +
        result.furnitureValueAzn -
        result.estimatedPriceAzn,
    ),
  ).toBeLessThanOrEqual(500);

  expect(Array.isArray(result.waterfall)).toBe(true);
  expect(result.waterfall.length).toBeGreaterThanOrEqual(3);

  const propertyStepSum = result.waterfall
    .filter((s) => {
      const lbl = (s.label ?? s.labelAz ?? s.name ?? "").toLowerCase();
      const isFurnitureStep =
        /(?:^|[\s,(])(əşya(?:lar|ların|nın|lı)?|mebel(?:lər|lərin)?)(?:$|[\s,):])/i.test(
          lbl,
        ) && !lbl.includes("əşyasız");
      return !isFurnitureStep && !lbl.includes("yekun");
    })
    .reduce((acc, s) => acc + (s.deltaAzn ?? s.amountAzn ?? s.valueAzn ?? 0), 0);

  expect(Math.abs(propertyStepSum - result.propertyOnlyAzn)).toBeLessThanOrEqual(
    500,
  );
}

export function assertNoSecretsInText(text: string): void {
  for (const pattern of FORBIDDEN_SECRET_PATTERNS) {
    expect(text).not.toContain(pattern);
  }
  expect(text).not.toMatch(/[A-Z]:\\Users\\/i);
  expect(text).not.toContain("at Object.");
}

export async function assertNoSecretsInPage(page: Page): Promise<void> {
  const html = await page.content();
  assertNoSecretsInText(html);

  const storageDump = await page.evaluate(() => {
    const ls: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) ls.push(`${k}=${window.localStorage.getItem(k)}`);
    }
    const ss: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k) ss.push(`${k}=${window.sessionStorage.getItem(k)}`);
    }
    return ls.join("\n") + "\n" + ss.join("\n");
  });
  assertNoSecretsInText(storageDump);
}

export interface ErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
  server500s: string[];
  assertClean: () => void;
}

export function attachErrorCollectors(page: Page): ErrorCollector {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const server500s: string[] = [];

  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      server500s.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    pageErrors,
    consoleErrors,
    server500s,
    assertClean: () => {
      expect(pageErrors, `Uncaught pageerrors: ${pageErrors.join("; ")}`).toEqual([]);
      expect(server500s, `HTTP 5xx responses: ${server500s.join("; ")}`).toEqual([]);
      expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    },
  };
}

export function assertAznFormatted(text: string): void {
  expect(text).toMatch(/(\d[\d\s\u00A0]*\s*(₼|AZN))/);
  expect(text).not.toMatch(/\d+[.,]00\s*(₼|AZN)/);
}

export function assertAzerbaijaniUiClean(bodyText: string): void {
  expect(bodyText).not.toContain("NaN");
  expect(bodyText).not.toContain("undefined");
  expect(bodyText).not.toContain("[object Object]");
  expect(bodyText).not.toContain("null ₼");
  expect(bodyText).not.toContain("Expected number, received nan");
  expect(bodyText).not.toContain("\uFFFD");
}
