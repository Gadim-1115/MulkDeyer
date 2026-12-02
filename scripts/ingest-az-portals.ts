import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import type {
  DocumentType,
  PropertyType,
  RepairLevel,
} from "@/lib/db/types";
import { deduplicateBrokerListings } from "@/lib/valuation/deduplicator";
import {
  normalizeAzText,
  resolveBaselineFromGeography,
  resolveLocationFromText,
} from "@/lib/valuation/geography";

export interface RealMarketListingRecord {
  seedKey: string;
  titleAz: string;
  citySlug: string;
  cityNameAz: string;
  districtSlug: string | null;
  districtNameAz: string | null;
  microDistrictSlug: string | null;
  microDistrictNameAz: string | null;
  propertyType: PropertyType;
  areaSqm: number;
  rooms: number;
  floor: number | null;
  totalFloors: number | null;
  repairLevel: RepairLevel;
  documentType: DocumentType;
  priceAzn: number;
  pricePerSqmAzn: number;
  sourcePortal: string;
  sourceUrl: string;
}

export interface RealRentalListingRecord {
  citySlug: string;
  districtSlug: string | null;
  microDistrictSlug: string | null;
  propertyType: PropertyType;
  areaSqm: number;
  rooms: number;
  monthlyRentAzn: number;
  rentPerSqmAzn: number;
  sourcePortal: string;
  sourceUrl: string;
}

export interface DistrictMarketStat {
  key: string;
  citySlug: string;
  districtSlug: string | null;
  propertyType: PropertyType;
  rawCount: number;
  uniqueCount: number;
  mergedDuplicatesCount: number;
  medianPricePerSqmAzn: number;
  p25PricePerSqmAzn: number;
  p75PricePerSqmAzn: number;
}

export interface DistrictRentalStat {
  key: string;
  citySlug: string;
  districtSlug: string | null;
  count: number;
  medianMonthlyRentAzn: number;
  medianRentPerSqmAzn: number;
  impliedGrossYieldPct: number | null;
}

const MAX_SALE_LISTINGS = 4_500;
const MIN_TARGET_SALE_LISTINGS = 1_000;
const CONCURRENCY = 5;

const ALLOWED_PORTAL_HOSTS = new Set([
  "kub.az",
  "www.kub.az",
  "ev10.az",
  "www.ev10.az",
  "yeniemlak.az",
  "www.yeniemlak.az",
  "vipemlak.az",
  "www.vipemlak.az",
  "binam.az",
  "www.binam.az",
  "tikili.az",
  "www.tikili.az",
  "bina.az",
  "www.bina.az",
  "tap.az",
  "www.tap.az",
  "lalafo.az",
  "www.lalafo.az",
]);

const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "az,en;q=0.9",
};

interface FetchPageResult {
  status: number;
  blocked: boolean;
  html: string;
}

async function fetchHtml(url: string): Promise<FetchPageResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 11_000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: REQUEST_HEADERS,
    });
    const html = await res.text();
    const headChunk = html.slice(0, 6000);
    const isCfChallenge =
      res.status === 403 ||
      res.status === 429 ||
      /just a moment|cf-browser-verification|cf-turnstile|attention required! \| cloudflare|enable javascript and cookies to continue/i.test(
        headChunk,
      );
    return {
      status: res.status,
      blocked: !res.ok || isCfChallenge,
      html,
    };
  } catch {
    return { status: 0, blocked: true, html: "" };
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeSafeListingUrl(rawHref: string | undefined, baseOrigin: string): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith("#") || /^javascript:/i.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, baseOrigin);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_PORTAL_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function spacedText($el: { html(): string | null; text(): string }): string {
  const html = $el.html();
  if (!html) return $el.text().replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim();
  return cheerio
    .load(html.replace(/</g, " <"))
    .text()
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inferPropertyType(
  textNorm: string,
  fallback: PropertyType = "yeni_tikili",
): PropertyType | null {
  if (
    (/torpaq sahesi|\btorpaq\b/.test(textNorm) || /\bsot\b/.test(textNorm)) &&
    !/heyet evi|bag evi|villa|menzil|tikili|ev\b/.test(textNorm)
  ) {
    return null;
  }
  if (/obyekt|ofis|kommersiya|magaza|qeyri-yasayis|qeyri yasayis/.test(textNorm)) {
    return "ofis_kommersiya";
  }
  if (/bag evi|villa/.test(textNorm)) return "bag_evi";
  if (/heyet evi|ferdi yasayis/.test(textNorm)) return "heyet_evi";
  if (/kohne tikili|kohne bina|xrusov|stalinka|leninqrad|kiyev|minsk/.test(textNorm)) {
    return "kohne_tikili";
  }
  if (/yeni tikili|yeni bina|bina ev|menzil/.test(textNorm)) return "yeni_tikili";
  return fallback;
}

function inferRepairLevel(textNorm: string): RepairLevel {
  if (/pod\s*mayak|temirsiz|suvaqsiz/.test(textNorm)) return "temirsiz";
  if (/dizayner|ela temir|euro|super temir|vip temir/.test(textNorm)) {
    return "ela_dizayner";
  }
  if (/yaxsi temir|temirli/.test(textNorm)) return "yaxsi";
  return "orta";
}

function inferDocumentType(textNorm: string): DocumentType {
  if (/cixaris|kupca|kupcali/.test(textNorm)) return "cixaris";
  if (/muqavile|order/.test(textNorm)) return "muqavile";
  if (/belediyye/.test(textNorm)) return "belediyye";
  return "cixaris";
}

function parseFloorPair(clean: string, reversedFirstIsTotal = false): {
  floor: number | null;
  totalFloors: number | null;
} {
  const m = clean.match(/(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/);
  if (!m) return { floor: null, totalFloors: null };
  let a = Number(m[1]);
  let b = Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1 || a > 45 || b > 45) {
    return { floor: null, totalFloors: null };
  }
  if (reversedFirstIsTotal || a > b) {
    // Handles formats like yeniemlak's "19 / 5 Mərtəbə" (total / current)
    const tmp = a;
    a = b;
    b = tmp;
  }
  if (a <= b) {
    return { floor: a, totalFloors: b };
  }
  return { floor: null, totalFloors: null };
}

function buildSaleRecord(params: {
  cleanText: string;
  sourcePortal: string;
  sourceUrl: string;
  priceAzn: number;
  areaSqm: number;
  rooms?: number | null;
  floor?: number | null;
  totalFloors?: number | null;
  fallbackPropertyType?: PropertyType;
  seedKey: string;
}): RealMarketListingRecord | null {
  const { cleanText, sourcePortal, sourceUrl, priceAzn, areaSqm } = params;
  if (!Number.isFinite(priceAzn) || priceAzn < 22_000 || priceAzn > 3_500_000) {
    return null;
  }
  if (!Number.isFinite(areaSqm) || areaSqm < 18 || areaSqm > 650) {
    return null;
  }
  if (/\/\s*(?:ay|gun|gün|sutka)|kiray[əe]|icar[əe]|günlük|gunluk/i.test(cleanText)) {
    return null;
  }

  const textNorm = normalizeAzText(cleanText);
  const propertyType = inferPropertyType(
    textNorm,
    params.fallbackPropertyType ?? "yeni_tikili",
  );
  if (!propertyType) return null;

  const pricePerSqmAzn = Math.round(priceAzn / areaSqm);
  if (pricePerSqmAzn < 450 || pricePerSqmAzn > 9_500) {
    return null;
  }

  const roomsMatch = cleanText.match(/(\d{1,2})\s*(?:otaql[ıi]|otaq)/i);
  const rooms =
    params.rooms && params.rooms >= 1
      ? Math.min(12, params.rooms)
      : roomsMatch
        ? Math.max(1, Math.min(12, Number(roomsMatch[1])))
        : Math.max(1, Math.min(6, Math.round(areaSqm / 34)));

  const loc = resolveLocationFromText(cleanText);
  if (!loc.citySlug) return null;
  if (loc.citySlug === "baki" && !loc.districtSlug && !loc.microDistrictSlug) {
    return null;
  }

  const geo = resolveBaselineFromGeography({
    cityOrRegion: loc.citySlug,
    district: loc.districtSlug ?? undefined,
    microDistrict: loc.microDistrictSlug ?? undefined,
    propertyType,
  });

  const repairLevel = inferRepairLevel(textNorm);
  const documentType = inferDocumentType(textNorm);
  const locLabel = geo.microDistrictNameAz ?? geo.districtNameAz ?? geo.cityNameAz;
  const ptLabel =
    propertyType === "yeni_tikili"
      ? "yeni tikili"
      : propertyType === "kohne_tikili"
        ? "köhnə tikili"
        : propertyType === "heyet_evi"
          ? "həyət evi"
          : propertyType === "bag_evi"
            ? "bağ evi"
            : "ofis / obyekt";

  return {
    seedKey: params.seedKey,
    titleAz: `${rooms} otaqlı ${ptLabel}, ${areaSqm} m², ${locLabel}`,
    citySlug: geo.citySlug,
    cityNameAz: geo.cityNameAz,
    districtSlug: geo.districtSlug,
    districtNameAz: geo.districtNameAz,
    microDistrictSlug: geo.microDistrictSlug,
    microDistrictNameAz: geo.microDistrictNameAz,
    propertyType,
    areaSqm,
    rooms,
    floor: params.floor ?? null,
    totalFloors: params.totalFloors ?? null,
    repairLevel,
    documentType,
    priceAzn: Math.round(priceAzn / 500) * 500,
    pricePerSqmAzn,
    sourcePortal,
    sourceUrl,
  };
}

function parseGenericPriceAzn(clean: string): number | null {
  const withoutUnit = clean.replace(
    /\d[\d\s.,]*\s*(?:azn|₼|manat)\s*\/\s*m[²2]?/gi,
    " ",
  );
  const match = withoutUnit.match(
    /(\d{1,3}(?:[\s.,]\d{3})+|\d{5,8})\s*(?:azn|₼|manat)/i,
  );
  if (!match) return null;
  const val = Number(match[1].replace(/[^\d]/g, ""));
  return Number.isFinite(val) ? val : null;
}

function parseAreaSqm(clean: string): number | null {
  const m = clean.match(/(\d{2,4}(?:[.,]\d+)?)\s*(?:m²|m2|kv\.?m|kv)/i);
  if (!m) return null;
  const val = Number(m[1].replace(",", "."));
  return Number.isFinite(val) ? val : null;
}

function extractKubAz(html: string): RealMarketListingRecord[] {
  const $ = cheerio.load(html);
  const out: RealMarketListingRecord[] = [];
  const seenHref = new Set<string>();

  $("div.item").each((_, el) => {
    const $card = $(el);
    const href = $card.find('a[href*="/elan/"]').first().attr("href");
    const safeUrl = normalizeSafeListingUrl(href, "https://kub.az");
    if (!safeUrl || seenHref.has(safeUrl)) return;
    seenHref.add(safeUrl);

    const decodedHref = (() => {
      try {
        return decodeURIComponent(href ?? "").replace(/-/g, " ");
      } catch {
        return href ?? "";
      }
    })();

    const clean = `${spacedText($card)} ${decodedHref}`
      .replace(/\s+/g, " ")
      .trim();

    const priceAzn = parseGenericPriceAzn(clean);
    const areaSqm = parseAreaSqm(clean);
    if (!priceAzn || !areaSqm) return;

    const { floor, totalFloors } = parseFloorPair(clean, false);

    let sourcePortal = "kub.az";
    if (/\bbina\.az\b/i.test(clean)) sourcePortal = "bina.az";
    else if (/\btap\.az\b/i.test(clean)) sourcePortal = "tap.az";
    else if (/\blalafo\.az\b/i.test(clean)) sourcePortal = "lalafo.az";

    const rec = buildSaleRecord({
      cleanText: clean,
      sourcePortal,
      sourceUrl: safeUrl,
      priceAzn,
      areaSqm,
      floor,
      totalFloors,
      seedKey: "temp",
    });
    if (rec) out.push(rec);
  });

  return out;
}

function extractEv10AzSale(html: string): RealMarketListingRecord[] {
  const $ = cheerio.load(html);
  const byHref = new Map<string, { texts: string[]; alts: string[] }>();

  $('a[href^="/posting/"]').each((_, el) => {
    const $a = $(el);
    const href = $a.attr("href");
    if (!href) return;
    const entry = byHref.get(href) ?? { texts: [], alts: [] };
    const t = spacedText($a);
    if (t) entry.texts.push(t);
    $a.find("img[alt]").each((__, img) => {
      const alt = $(img).attr("alt")?.trim();
      if (alt) entry.alts.push(alt);
    });
    byHref.set(href, entry);
  });

  const out: RealMarketListingRecord[] = [];
  for (const [href, entry] of byHref.entries()) {
    const safeUrl = normalizeSafeListingUrl(href, "https://ev10.az");
    if (!safeUrl) continue;
    const clean = [...entry.texts, ...entry.alts]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    const priceAzn = parseGenericPriceAzn(clean);
    const areaSqm = parseAreaSqm(clean);
    if (!priceAzn || !areaSqm) continue;

    const { floor, totalFloors } = parseFloorPair(clean, false);
    const rec = buildSaleRecord({
      cleanText: clean,
      sourcePortal: "ev10.az",
      sourceUrl: safeUrl,
      priceAzn,
      areaSqm,
      floor,
      totalFloors,
      seedKey: "temp",
    });
    if (rec) out.push(rec);
  }
  return out;
}

function extractEv10AzRent(html: string): RealRentalListingRecord[] {
  const $ = cheerio.load(html);
  const byHref = new Map<string, { texts: string[]; alts: string[] }>();

  $('a[href^="/posting/"]').each((_, el) => {
    const $a = $(el);
    const href = $a.attr("href");
    if (!href) return;
    const entry = byHref.get(href) ?? { texts: [], alts: [] };
    const t = spacedText($a);
    if (t) entry.texts.push(t);
    $a.find("img[alt]").each((__, img) => {
      const alt = $(img).attr("alt")?.trim();
      if (alt) entry.alts.push(alt);
    });
    byHref.set(href, entry);
  });

  const out: RealRentalListingRecord[] = [];
  for (const [href, entry] of byHref.entries()) {
    const safeUrl = normalizeSafeListingUrl(href, "https://ev10.az");
    if (!safeUrl) continue;
    const clean = [...entry.texts, ...entry.alts]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (/günlük|gunluk|sutka/i.test(clean)) continue;

    const rentMatch = clean.match(
      /(\d{1,3}(?:[\s.,]\d{3})+|\d{3,5})\s*(?:azn|₼|manat)\s*\/\s*ay/i,
    );
    if (!rentMatch) continue;
    const monthlyRentAzn = Number(rentMatch[1].replace(/[^\d]/g, ""));
    if (!Number.isFinite(monthlyRentAzn) || monthlyRentAzn < 180 || monthlyRentAzn > 12_000) {
      continue;
    }

    const areaSqm = parseAreaSqm(clean);
    if (!areaSqm || areaSqm < 18 || areaSqm > 500) continue;

    const propertyType = inferPropertyType(normalizeAzText(clean), "yeni_tikili");
    if (!propertyType) continue;

    const loc = resolveLocationFromText(clean);
    if (!loc.citySlug) continue;
    if (loc.citySlug === "baki" && !loc.districtSlug && !loc.microDistrictSlug) {
      continue;
    }

    const geo = resolveBaselineFromGeography({
      cityOrRegion: loc.citySlug,
      district: loc.districtSlug ?? undefined,
      microDistrict: loc.microDistrictSlug ?? undefined,
      propertyType,
    });

    const roomsMatch = clean.match(/(\d{1,2})\s*(?:otaql[ıi]|otaq)/i);
    const rooms = roomsMatch
      ? Math.max(1, Math.min(10, Number(roomsMatch[1])))
      : Math.max(1, Math.min(5, Math.round(areaSqm / 34)));

    out.push({
      citySlug: geo.citySlug,
      districtSlug: geo.districtSlug,
      microDistrictSlug: geo.microDistrictSlug,
      propertyType,
      areaSqm,
      rooms,
      monthlyRentAzn,
      rentPerSqmAzn: Number((monthlyRentAzn / areaSqm).toFixed(2)),
      sourcePortal: "ev10.az",
      sourceUrl: safeUrl,
    });
  }
  return out;
}

function extractYeniemlakSale(
  html: string,
  fallbackPropertyType: PropertyType,
): RealMarketListingRecord[] {
  const $ = cheerio.load(html);
  const out: RealMarketListingRecord[] = [];
  const seenHref = new Set<string>();

  $("table.list").each((_, el) => {
    const $table = $(el);
    const href = $table.find('a[href*="/elan/"]').first().attr("href");
    const safeUrl = normalizeSafeListingUrl(href, "https://yeniemlak.az");
    if (!safeUrl || seenHref.has(safeUrl)) return;
    seenHref.add(safeUrl);

    const clean = spacedText($table);
    let priceAzn = parseGenericPriceAzn(clean);
    if (!priceAzn) {
      const m = clean.match(/Sat[ıi]l[ıi]r\s+(\d[\d\s]{4,9})/i);
      if (m) priceAzn = Number(m[1].replace(/\s+/g, ""));
    }
    const areaSqm = parseAreaSqm(clean);
    if (!priceAzn || !areaSqm) return;

    const { floor, totalFloors } = parseFloorPair(clean, true);
    const rec = buildSaleRecord({
      cleanText: clean,
      sourcePortal: "yeniemlak.az",
      sourceUrl: safeUrl,
      priceAzn,
      areaSqm,
      floor,
      totalFloors,
      fallbackPropertyType,
      seedKey: "temp",
    });
    if (rec) out.push(rec);
  });

  return out;
}

function extractYeniemlakRent(html: string): RealRentalListingRecord[] {
  const $ = cheerio.load(html);
  const out: RealRentalListingRecord[] = [];
  const seenHref = new Set<string>();

  $("table.list").each((_, el) => {
    const $table = $(el);
    const href = $table.find('a[href*="/elan/"]').first().attr("href");
    const safeUrl = normalizeSafeListingUrl(href, "https://yeniemlak.az");
    if (!safeUrl || seenHref.has(safeUrl)) return;
    seenHref.add(safeUrl);

    const clean = spacedText($table);
    if (/günlük|gunluk|sutka/i.test(clean)) return;

    const m = clean.match(/Kiray[əe]\s+(\d[\d\s]{2,6})/i);
    if (!m) return;
    const monthlyRentAzn = Number(m[1].replace(/\s+/g, ""));
    if (!Number.isFinite(monthlyRentAzn) || monthlyRentAzn < 180 || monthlyRentAzn > 12_000) {
      return;
    }

    const areaSqm = parseAreaSqm(clean);
    if (!areaSqm || areaSqm < 18 || areaSqm > 500) return;

    const propertyType = inferPropertyType(normalizeAzText(clean), "yeni_tikili");
    if (!propertyType) return;

    const loc = resolveLocationFromText(clean);
    if (!loc.citySlug) return;
    if (loc.citySlug === "baki" && !loc.districtSlug && !loc.microDistrictSlug) {
      return;
    }

    const geo = resolveBaselineFromGeography({
      cityOrRegion: loc.citySlug,
      district: loc.districtSlug ?? undefined,
      microDistrict: loc.microDistrictSlug ?? undefined,
      propertyType,
    });

    const roomsMatch = clean.match(/(\d{1,2})\s*(?:otaql[ıi]|otaq)/i);
    const rooms = roomsMatch
      ? Math.max(1, Math.min(10, Number(roomsMatch[1])))
      : Math.max(1, Math.min(5, Math.round(areaSqm / 34)));

    out.push({
      citySlug: geo.citySlug,
      districtSlug: geo.districtSlug,
      microDistrictSlug: geo.microDistrictSlug,
      propertyType,
      areaSqm,
      rooms,
      monthlyRentAzn,
      rentPerSqmAzn: Number((monthlyRentAzn / areaSqm).toFixed(2)),
      sourcePortal: "yeniemlak.az",
      sourceUrl: safeUrl,
    });
  });

  return out;
}

function extractVipemlakSale(html: string): RealMarketListingRecord[] {
  const $ = cheerio.load(html);
  const out: RealMarketListingRecord[] = [];
  const seenHref = new Set<string>();

  $('a[href$=".html"]').each((_, el) => {
    const $a = $(el);
    const href = $a.attr("href");
    const safeUrl = normalizeSafeListingUrl(href, "https://vipemlak.az");
    if (!safeUrl || seenHref.has(safeUrl)) return;

    const $container = $a.closest("div, li, article, tr");
    const clean = ($container.length ? spacedText($container) : spacedText($a))
      .replace(/\s+/g, " ")
      .trim();
    const priceAzn = parseGenericPriceAzn(clean);
    const areaSqm = parseAreaSqm(clean);
    if (!priceAzn || !areaSqm) return;

    seenHref.add(safeUrl);
    const { floor, totalFloors } = parseFloorPair(clean, false);
    const rec = buildSaleRecord({
      cleanText: clean,
      sourcePortal: "vipemlak.az",
      sourceUrl: safeUrl,
      priceAzn,
      areaSqm,
      floor,
      totalFloors,
      seedKey: "temp",
    });
    if (rec) out.push(rec);
  });

  return out;
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => next()),
  );
  return results;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * p)),
  );
  return sorted[idx];
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

async function main() {
  const portalReport: Record<
    string,
    { status: string; pagesFetched: number; parsedCount: number }
  > = {};

  const rawSales: RealMarketListingRecord[] = [];
  const rawRentals: RealRentalListingRecord[] = [];

  // 1. Check anti-bot / CSR portals politely (1 request each, never bypass!)
  const singleChecks: Array<{ portal: string; url: string }> = [
    { portal: "emlak.az", url: "https://www.emlak.az/" },
    { portal: "evonline.az", url: "https://evonline.az/" },
    { portal: "arenda.az", url: "https://arenda.az/ev-elanlari-saytlari/" },
    { portal: "bina.az", url: "https://bina.az/alqi-satqi/menziller" },
    { portal: "binam.az", url: "https://binam.az/items?estate_type_id=1&page=1" },
    {
      portal: "tikili.az",
      url: "https://tikili.az/elan-search.php?dil=az&elan_type=satish&emlak_type=y_bina",
    },
    { portal: "vipemlak.az", url: "https://vipemlak.az/ev+alqi+satqisi+ucuz" },
  ];

  await runPool(singleChecks, 4, async (target) => {
    const res = await fetchHtml(target.url);
    if (res.blocked) {
      portalReport[target.portal] = {
        status: `SKIPPED_ANTIBOT_HTTP_${res.status}`,
        pagesFetched: 1,
        parsedCount: 0,
      };
      return;
    }
    let parsedCount = 0;
    if (target.portal === "vipemlak.az") {
      const recs = extractVipemlakSale(res.html);
      rawSales.push(...recs);
      parsedCount = recs.length;
    }
    portalReport[target.portal] = {
      status: `OK_HTTP_${res.status}`,
      pagesFetched: 1,
      parsedCount,
    };
  });

  // 2. Paginate kub.az (pages 1..110)
  const kubPages = Array.from({ length: 110 }, (_, i) => i + 1);
  let kubOk = 0;
  let kubParsed = 0;
  let kubBlocked = false;
  await runPool(kubPages, CONCURRENCY, async (page) => {
    if (kubBlocked) return;
    const res = await fetchHtml(`https://kub.az/RealEstate/Search?page=${page}`);
    if (res.blocked) {
      if (res.status === 403 || res.status === 429) kubBlocked = true;
      return;
    }
    kubOk += 1;
    const recs = extractKubAz(res.html);
    kubParsed += recs.length;
    rawSales.push(...recs);
  });
  portalReport["kub.az"] = {
    status: kubBlocked ? "PARTIAL_RATE_LIMIT" : "OK_HTTP_200",
    pagesFetched: kubOk,
    parsedCount: kubParsed,
  };

  // 3. Paginate ev10.az sale (1..42) and rent (1..12)
  const ev10SalePages = Array.from({ length: 42 }, (_, i) => i + 1);
  let ev10Ok = 0;
  let ev10Parsed = 0;
  let ev10Blocked = false;
  await runPool(ev10SalePages, CONCURRENCY, async (page) => {
    if (ev10Blocked) return;
    const res = await fetchHtml(`https://ev10.az/alqi-satqi?page=${page}`);
    if (res.blocked) {
      if (res.status === 403 || res.status === 429) ev10Blocked = true;
      return;
    }
    ev10Ok += 1;
    const recs = extractEv10AzSale(res.html);
    ev10Parsed += recs.length;
    rawSales.push(...recs);
  });

  const ev10RentPages = Array.from({ length: 12 }, (_, i) => i + 1);
  let ev10RentCount = 0;
  await runPool(ev10RentPages, CONCURRENCY, async (page) => {
    if (ev10Blocked) return;
    const res = await fetchHtml(`https://ev10.az/kiraye?page=${page}`);
    if (res.blocked) return;
    const recs = extractEv10AzRent(res.html);
    ev10RentCount += recs.length;
    rawRentals.push(...recs);
  });

  portalReport["ev10.az"] = {
    status: ev10Blocked ? "PARTIAL_RATE_LIMIT" : "OK_HTTP_200",
    pagesFetched: ev10Ok,
    parsedCount: ev10Parsed,
  };

  // 4. Paginate yeniemlak.az sale (apartments + houses + commercial) and rent
  const yeniUrls: Array<{ url: string; pt: PropertyType }> = [
    ...Array.from({ length: 24 }, (_, i) => ({
      url: `https://yeniemlak.az/elan/axtar?elan_nov=1&emlak=1&page=${i + 1}`,
      pt: "yeni_tikili" as PropertyType,
    })),
    ...Array.from({ length: 10 }, (_, i) => ({
      url: `https://yeniemlak.az/elan/axtar?elan_nov=1&emlak=2&page=${i + 1}`,
      pt: "heyet_evi" as PropertyType,
    })),
    ...Array.from({ length: 6 }, (_, i) => ({
      url: `https://yeniemlak.az/elan/axtar?elan_nov=1&emlak=4&page=${i + 1}`,
      pt: "ofis_kommersiya" as PropertyType,
    })),
  ];

  let yeniOk = 0;
  let yeniParsed = 0;
  let yeniBlocked = false;
  await runPool(yeniUrls, CONCURRENCY, async (item) => {
    if (yeniBlocked) return;
    const res = await fetchHtml(item.url);
    if (res.blocked) {
      if (res.status === 403 || res.status === 429) yeniBlocked = true;
      return;
    }
    yeniOk += 1;
    const recs = extractYeniemlakSale(res.html, item.pt);
    yeniParsed += recs.length;
    rawSales.push(...recs);
  });

  const yeniRentPages = Array.from({ length: 8 }, (_, i) => i + 1);
  let yeniRentCount = 0;
  await runPool(yeniRentPages, CONCURRENCY, async (page) => {
    if (yeniBlocked) return;
    const res = await fetchHtml(
      `https://yeniemlak.az/elan/axtar?elan_nov=2&emlak=1&page=${page}`,
    );
    if (res.blocked) return;
    const recs = extractYeniemlakRent(res.html);
    yeniRentCount += recs.length;
    rawRentals.push(...recs);
  });

  portalReport["yeniemlak.az"] = {
    status: yeniBlocked ? "PARTIAL_RATE_LIMIT" : "OK_HTTP_200",
    pagesFetched: yeniOk,
    parsedCount: yeniParsed,
  };

  // 5. Deduplicate exact URLs & identical portal records, cap at MAX_SALE_LISTINGS
  const seenUrl = new Set<string>();
  const seenSig = new Set<string>();
  const uniqueSales: RealMarketListingRecord[] = [];
  for (const r of rawSales) {
    if (seenUrl.has(r.sourceUrl)) continue;
    const sig = `${r.sourcePortal}|${r.citySlug}|${r.districtSlug ?? ""}|${r.propertyType}|${r.areaSqm}|${r.rooms}|${r.priceAzn}`;
    if (seenSig.has(sig)) continue;
    seenUrl.add(r.sourceUrl);
    seenSig.add(sig);
    uniqueSales.push(r);
  }

  const cappedSales = uniqueSales.slice(0, MAX_SALE_LISTINGS).map((r, i) => ({
    ...r,
    seedKey: `real-portal-${String(i + 1).padStart(4, "0")}`,
  }));

  if (cappedSales.length < MIN_TARGET_SALE_LISTINGS) {
    console.warn(
      `[WARN] Collected ${cappedSales.length} listings (below ${MIN_TARGET_SALE_LISTINGS}).`,
    );
  }

  // 6. Broker duplicate clustering & per-district market stats
  const dedupAnalysis = deduplicateBrokerListings(
    cappedSales.map((r) => ({
      id: r.seedKey,
      titleAz: r.titleAz,
      citySlug: r.citySlug,
      cityNameAz: r.cityNameAz,
      districtSlug: r.districtSlug,
      districtNameAz: r.districtNameAz,
      microDistrictSlug: r.microDistrictSlug,
      microDistrictNameAz: r.microDistrictNameAz,
      propertyType: r.propertyType,
      areaSqm: r.areaSqm,
      rooms: r.rooms,
      floor: r.floor,
      totalFloors: r.totalFloors,
      repairLevel: r.repairLevel,
      documentType: r.documentType,
      priceAzn: r.priceAzn,
      pricePerSqmAzn: r.pricePerSqmAzn,
      sourcePortal: r.sourcePortal,
      sourceUrl: r.sourceUrl,
      similarityScore: 80,
    })),
  );

  // Per-(citySlug, districtSlug, propertyType) market stats
  const bucketMap = new Map<string, RealMarketListingRecord[]>();
  for (const r of cappedSales) {
    const key = `${r.citySlug}:${r.districtSlug ?? ""}:${r.propertyType}`;
    const arr = bucketMap.get(key) ?? [];
    arr.push(r);
    bucketMap.set(key, arr);
  }

  const districtMarketStats: DistrictMarketStat[] = [];
  for (const [key, group] of bucketMap.entries()) {
    if (group.length < 3) continue;
    const dedup = deduplicateBrokerListings(
      group.map((r) => ({
        id: r.seedKey,
        titleAz: r.titleAz,
        citySlug: r.citySlug,
        cityNameAz: r.cityNameAz,
        districtSlug: r.districtSlug,
        districtNameAz: r.districtNameAz,
        microDistrictSlug: r.microDistrictSlug,
        microDistrictNameAz: r.microDistrictNameAz,
        propertyType: r.propertyType,
        areaSqm: r.areaSqm,
        rooms: r.rooms,
        floor: r.floor,
        totalFloors: r.totalFloors,
        repairLevel: r.repairLevel,
        documentType: r.documentType,
        priceAzn: r.priceAzn,
        pricePerSqmAzn: r.pricePerSqmAzn,
        sourcePortal: r.sourcePortal,
        sourceUrl: r.sourceUrl,
        similarityScore: 80,
      })),
    );
    const sqms = dedup.items
      .map((i) => i.pricePerSqmAzn)
      .sort((a, b) => a - b);
    districtMarketStats.push({
      key,
      citySlug: group[0].citySlug,
      districtSlug: group[0].districtSlug,
      propertyType: group[0].propertyType,
      rawCount: dedup.stats.rawCount,
      uniqueCount: dedup.stats.uniqueCount,
      mergedDuplicatesCount: dedup.stats.mergedDuplicatesCount,
      medianPricePerSqmAzn: computeMedian(sqms),
      p25PricePerSqmAzn: percentile(sqms, 0.25),
      p75PricePerSqmAzn: percentile(sqms, 0.75),
    });
  }
  districtMarketStats.sort((a, b) => b.uniqueCount - a.uniqueCount);

  // Deduplicate rentals by sourceUrl
  const seenRentUrl = new Set<string>();
  const uniqueRentals = rawRentals.filter((r) => {
    if (seenRentUrl.has(r.sourceUrl)) return false;
    seenRentUrl.add(r.sourceUrl);
    return true;
  });

  const rentBuckets = new Map<string, RealRentalListingRecord[]>();
  for (const r of uniqueRentals) {
    const key = `${r.citySlug}:${r.districtSlug ?? ""}`;
    const arr = rentBuckets.get(key) ?? [];
    arr.push(r);
    rentBuckets.set(key, arr);
  }

  const districtRentalStats: DistrictRentalStat[] = [];
  for (const [key, group] of rentBuckets.entries()) {
    if (group.length < 3) continue;
    const medMonthly = computeMedian(group.map((g) => g.monthlyRentAzn));
    const rentPerSqms = group
      .map((g) => g.rentPerSqmAzn)
      .sort((a, b) => a - b);
    const midIdx = Math.floor(rentPerSqms.length / 2);
    const medRentPerSqm =
      rentPerSqms.length % 2 === 1
        ? rentPerSqms[midIdx]
        : Number(((rentPerSqms[midIdx - 1] + rentPerSqms[midIdx]) / 2).toFixed(2));

    // Look up matching sale stat (yeni_tikili or kohne_tikili average)
    const matchingSales = districtMarketStats.filter(
      (s) =>
        s.citySlug === group[0].citySlug &&
        s.districtSlug === group[0].districtSlug &&
        (s.propertyType === "yeni_tikili" || s.propertyType === "kohne_tikili"),
    );
    const avgSaleSqm =
      matchingSales.length > 0
        ? matchingSales.reduce((s, m) => s + m.medianPricePerSqmAzn, 0) /
          matchingSales.length
        : 0;
    const impliedYield =
      avgSaleSqm > 0
        ? Number((((medRentPerSqm * 12) / avgSaleSqm) * 100).toFixed(2))
        : null;

    districtRentalStats.push({
      key,
      citySlug: group[0].citySlug,
      districtSlug: group[0].districtSlug,
      count: group.length,
      medianMonthlyRentAzn: medMonthly,
      medianRentPerSqmAzn: medRentPerSqm,
      impliedGrossYieldPct: impliedYield,
    });
  }
  districtRentalStats.sort((a, b) => b.count - a.count);

  // Portal distribution inside cappedSales
  const portalBreakdown: Record<string, number> = {};
  for (const r of cappedSales) {
    portalBreakdown[r.sourcePortal] = (portalBreakdown[r.sourcePortal] ?? 0) + 1;
  }

  const outPath = path.resolve(
    process.cwd(),
    "src/lib/db/real-market-snapshot.json",
  );
  const snapshotPayload = {
    generatedAt: new Date().toISOString(),
    portalReport,
    portalBreakdown,
    rawUniqueListings: uniqueSales.length,
    savedListingsCount: cappedSales.length,
    dedupStats: dedupAnalysis.stats,
    districtMarketStats,
    rentalMarketStats: {
      totalRentalsScraped: uniqueRentals.length,
      ev10Rentals: ev10RentCount,
      yeniemlakRentals: yeniRentCount,
      medianMonthlyRentAzn: computeMedian(uniqueRentals.map((r) => r.monthlyRentAzn)),
      districtRentalStats,
    },
    listings: cappedSales,
  };

  await fs.writeFile(outPath, JSON.stringify(snapshotPayload, null, 2), "utf8");
  console.log(
    JSON.stringify(
      {
        portalReport,
        portalBreakdown,
        rawUniqueListings: uniqueSales.length,
        savedListingsCount: cappedSales.length,
        dedupStats: dedupAnalysis.stats,
        topDistrictSaleMedians: districtMarketStats.slice(0, 20),
        rentalMarketSummary: {
          totalRentalsScraped: uniqueRentals.length,
          medianMonthlyRentAzn: snapshotPayload.rentalMarketStats.medianMonthlyRentAzn,
          topDistrictRentals: districtRentalStats.slice(0, 15),
        },
        savedTo: "src/lib/db/real-market-snapshot.json",
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

void main();
