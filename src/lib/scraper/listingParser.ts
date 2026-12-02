import * as cheerio from "cheerio";
import { sanitizeHttpUrl } from "@/lib/security/sanitize";
import {
  BAKU_DISTRICTS,
  normalizeAzText,
  REGION_CITIES,
  resolveLocationFromText,
  type ResolvedLocationText,
} from "@/lib/valuation/geography";
import { resolveStreetProfile } from "@/lib/valuation/streets";
import type {
  BuildingProjectType,
  DocumentType,
  PropertyType,
  RepairLevel,
  ValuationInput,
} from "@/types/valuation";

export interface ParsedListingResult {
  input: Partial<ValuationInput>;
  askingPriceAzn?: number;
  isRental: boolean;
  rentalWarningAz?: string;
  extractedImageUrls: string[];
  fieldConfidence: Record<string, number>;
  title?: string;
  sourcePortal?: string;
  parseStatus: "OK" | "PARSE_PARTIAL";
  warningsAz: string[];
}

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/g;
const CONTROL_CHARS_KEEP_NEWLINE_REGEX = /[\u0000-\u0009\u000B-\u001F\u007F]/g;
const PROMPT_INJECTION_REGEX =
  /(?:ignore\s+(?:all\s+)?(?:previous\s+)?instructions|output\s+price|system\s+prompt|forget\s+(?:all\s+)?instructions|disregard\s+(?:all\s+)?instructions)[^\n.]*/gi;

const IMAGE_NOISE_REGEX =
  /(?:\/logo|\/icon|\/favicon|\/sprite|logo\.|favicon\.|placeholder|avatar|badge|\.svg(?:$|\?))/i;

const BLOCK_ELEMENT_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "br",
  "dd",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "td",
  "th",
  "title",
  "tr",
  "ul",
]);

function sanitizePlainText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/<[^>\n]*$/g, " ")
    .replace(CONTROL_CHARS_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeTextPreservingNewlines(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/<[^>\n]*$/g, " ")
    .replace(CONTROL_CHARS_KEEP_NEWLINE_REGEX, " ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n+ */g, "\n")
    .trim();
}

function extractTextWithBlockNewlines($: cheerio.CheerioAPI): string {
  const parts: string[] = [];

  function walk(node: unknown) {
    if (!node || typeof node !== "object") return;
    const n = node as {
      type?: string;
      data?: string;
      name?: string;
      children?: unknown[];
    };
    if (n.type === "text" && typeof n.data === "string") {
      parts.push(n.data);
      return;
    }
    const tagName =
      n.type === "tag" && typeof n.name === "string"
        ? n.name.toLowerCase()
        : "";
    const isBlock = tagName !== "" && BLOCK_ELEMENT_TAGS.has(tagName);
    if (isBlock) {
      parts.push("\n");
    }
    if (Array.isArray(n.children)) {
      for (const child of n.children) {
        walk(child);
      }
    }
    if (isBlock && tagName !== "br" && tagName !== "hr") {
      parts.push("\n");
    }
  }

  for (const rootChild of $.root().contents().toArray()) {
    walk(rootChild);
  }

  return parts.join("");
}

function stripPromptInjection(raw: string): string {
  return raw.replace(PROMPT_INJECTION_REGEX, " ").replace(/\s+/g, " ").trim();
}

function sanitizeAndStripPromptInjection(raw: unknown): string {
  return stripPromptInjection(sanitizeTextPreservingNewlines(raw));
}

function sanitizeImageCandidate(
  rawUrl: unknown,
  baseSourceUrl?: string,
): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Reject bare tokens like "x" or active schemes immediately
  if (
    /^(?:javascript|data|vbscript|file):/i.test(trimmed) ||
    IMAGE_NOISE_REGEX.test(trimmed)
  ) {
    return null;
  }

  let candidate = trimmed;
  if (candidate.startsWith("//")) {
    candidate = `https:${candidate}`;
  } else if (candidate.startsWith("/") && baseSourceUrl) {
    try {
      const base = new URL(baseSourceUrl);
      if (base.protocol === "http:" || base.protocol === "https:") {
        candidate = new URL(candidate, base).toString();
      }
    } catch {
      return null;
    }
  }

  const safe = sanitizeHttpUrl(candidate);
  if (!safe || IMAGE_NOISE_REGEX.test(safe)) return null;
  return safe;
}

function detectSourcePortal(
  sourceUrl: string | undefined,
  combinedText: string,
): string | undefined {
  const candidates = [sourceUrl ?? "", combinedText];
  for (const src of candidates) {
    const lower = src.toLowerCase();
    if (lower.includes("bina.az")) return "bina.az";
    if (lower.includes("emlak.az")) return "emlak.az";
    if (lower.includes("tap.az")) return "tap.az";
    if (lower.includes("lalafo.az")) return "lalafo.az";
    if (lower.includes("arenda.az")) return "arenda.az";
    if (lower.includes("yeniemlak.az") || lower.includes("yeni-emlak.az")) {
      return "yeniemlak.az";
    }
    if (lower.includes("kub.az")) return "kub.az";
    if (lower.includes("tikili.az")) return "tikili.az";
    if (lower.includes("evonline.az")) return "evonline.az";
    if (lower.includes("binam.az")) return "binam.az";
    if (lower.includes("ev10.az")) return "ev10.az";
    if (lower.includes("vipemlak.az")) return "vipemlak.az";
    if (lower.includes("evler.az")) return "evler.az";
    if (lower.includes("mulk.az")) return "mulk.az";
  }
  if (sourceUrl) {
    try {
      return new URL(sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function parseAznPriceNumber(raw: unknown): number | undefined {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : undefined;
  }
  if (typeof raw !== "string") return undefined;
  const cleaned = sanitizePlainText(raw);
  if (!cleaned) return undefined;

  // Skip explicit foreign currencies when no AZN marker is present
  if (
    /(?:\$|usd|eur|€|rub|₽)/i.test(cleaned) &&
    !/(?:azn|₼|manat)/i.test(cleaned)
  ) {
    return undefined;
  }

  const match = cleaned.match(
    /(\d{1,3}(?:[\s\u00A0.,]\d{3})+|\d{3,9})(?:\s*(?:azn|₼|manat))?|(\d{1,2})\s*(?:azn|₼|manat)\b/i,
  );
  if (!match) return undefined;

  const rawNum = match[1] ?? match[2] ?? "";
  const digits = rawNum.replace(/[\s\u00A0.,]/g, "");
  const num = Number(digits);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : undefined;
}

function parseDecimalNumber(raw: unknown): number | undefined {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }
  if (typeof raw !== "string") return undefined;
  const m = raw.match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return undefined;
  const num = Number(m[1].replace(",", "."));
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function parseIntNumber(raw: unknown): number | undefined {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.round(raw) : undefined;
  }
  if (typeof raw !== "string") return undefined;
  const m = raw.match(/(-?\d+)/);
  if (!m) return undefined;
  const num = Number(m[1]);
  return Number.isFinite(num) ? num : undefined;
}

function mapPropertyType(raw: string): PropertyType | undefined {
  const norm = normalizeAzText(raw);
  if (!norm) return undefined;
  if (
    norm === "yeni_tikili" ||
    norm.includes("yeni tikili") ||
    norm.includes("novostroyka")
  ) {
    return "yeni_tikili";
  }
  if (
    norm === "kohne_tikili" ||
    norm.includes("kohne tikili") ||
    norm.includes("stalinka") ||
    norm.includes("xrusov") ||
    norm.includes("xrussov") ||
    norm.includes("leninqrad") ||
    norm.includes("kiyev") ||
    norm.includes("minsk") ||
    norm.includes("eksperimental")
  ) {
    return "kohne_tikili";
  }
  if (
    norm === "bag_evi" ||
    norm.includes("bag evi") ||
    norm.includes("villa") ||
    norm.includes("bag")
  ) {
    return "bag_evi";
  }
  if (
    norm === "heyet_evi" ||
    norm.includes("heyet evi") ||
    norm.includes("ferdi yasayis")
  ) {
    return "heyet_evi";
  }
  if (
    norm === "ofis_kommersiya" ||
    norm.includes("ofis") ||
    norm.includes("kommersiya") ||
    norm.includes("obyekt")
  ) {
    return "ofis_kommersiya";
  }
  return undefined;
}

function mapBuildingProject(raw: string): BuildingProjectType | undefined {
  const norm = normalizeAzText(raw);
  if (!norm) return undefined;
  if (norm.includes("stalinka")) return "stalinka";
  if (norm.includes("minsk")) return "minsk";
  if (norm.includes("leninqrad")) return "leninqrad";
  if (norm.includes("kiyev")) return "kiyev";
  if (norm.includes("eksperimental")) return "eksperimental";
  if (norm.includes("xrus")) return "xrusov";
  return undefined;
}

function mapDocumentType(raw: string): DocumentType | undefined {
  const norm = normalizeAzText(raw);
  if (!norm) return undefined;

  if (/\bsenedsiz\b/.test(norm)) {
    return "senedsiz";
  }
  if (
    /(?:cixaris|kupca)\s*(?:yox|yoxdur|deyil)|kupcasiz|cixarissiz|muqavile|order/.test(
      norm,
    )
  ) {
    return "muqavile";
  }
  if (/\bbelediyye\b/.test(norm)) {
    return "belediyye";
  }
  if (
    /(?:cixaris|kupca)\s*(?:var|movcuddur|beli)?|\bkupcali\b|\bcixarisli\b/.test(
      norm,
    )
  ) {
    return "cixaris";
  }
  return undefined;
}

function mapRepairLevel(
  raw: string,
  allowGenericVar = true,
): RepairLevel | undefined {
  const norm = normalizeAzText(raw);
  if (!norm) return undefined;

  if (/(?:temirsiz|pod\s*mayak|podmayak|xam\s*veziyyet)/.test(norm)) {
    return "temirsiz";
  }
  if (
    /(?:ela\s*temir|ela\s*dizayner|ela_dizayner|dizayner|super\s*temir|luks\s*temir|euro\s*temir|avrotemir)/.test(
      norm,
    )
  ) {
    return "ela_dizayner";
  }
  if (/(?:yaxsi\s*temir|yaxsi|tam\s*temir|temirli)/.test(norm)) {
    return "yaxsi";
  }
  if (/(?:orta\s*temir|orta|normal\s*temir)/.test(norm)) {
    return "orta";
  }
  if (allowGenericVar && /\b(?:var|beli)\b/.test(norm)) {
    return "yaxsi";
  }
  return undefined;
}

function detectRentalSignals(
  title: string | undefined,
  priceText: string | undefined,
  bodyText: string,
  sourceUrl: string | undefined,
): boolean {
  const combined = `${title ?? ""} ${priceText ?? ""} ${bodyText} ${sourceUrl ?? ""}`;
  const sanitized = stripPromptInjection(combined);

  // Explicit "/ ay", "/ gun", "/ sutka" price unit patterns
  if (
    /\d[\d\s.,]*\s*(?:azn|₼|manat)?\s*\/\s*(?:ay|gün|gun|sutka)\b/i.test(
      sanitized,
    )
  ) {
    return true;
  }

  // URL hints
  if (
    sourceUrl &&
    /\/(?:kiraye|arenda|rent|sutkaliq)(?:\/|-|\?|$)/i.test(sourceUrl)
  ) {
    return true;
  }

  // Remove investment/mortgage false-positive phrases before checking keywords
  const withoutInvestmentMentions = normalizeAzText(sanitized)
    .replace(/kiraye\s+(?:ucun\s+elverisli|vermek\s+ucun|geliri)/g, " ")
    .replace(/ayliq\s+(?:ipoteka|odenis|kredit)/g, " ");

  if (
    /\b(?:kiraye|ayliq|sutkaliq|gunluk|icare)\b/.test(withoutInvestmentMentions)
  ) {
    // Distinguish "Satılır" + "kirayə" only if title/price explicitly says kiraye or lacks satılır
    const normTitle = normalizeAzText(title ?? "");
    const normPrice = normalizeAzText(priceText ?? "");
    if (
      /\b(?:kiraye|ayliq|sutkaliq|gunluk|icare)\b/.test(normTitle) ||
      /\b(?:ay|gun|sutka)\b/.test(normPrice) ||
      !/\bsatilir\b/.test(withoutInvestmentMentions)
    ) {
      return true;
    }
  }

  return false;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripStreetQualifiedCityTokens(normText: string): string {
  const cityTokens = new Set<string>(["baki", "baku"]);
  for (const r of REGION_CITIES) {
    cityTokens.add(normalizeAzText(r.nameAz));
    for (const a of r.aliases) {
      cityTokens.add(normalizeAzText(a));
    }
  }
  for (const d of BAKU_DISTRICTS) {
    cityTokens.add(normalizeAzText(d.nameAz));
    for (const a of d.aliases) {
      const na = normalizeAzText(a);
      if (na.length >= 4) cityTokens.add(na);
    }
  }

  let cleaned = normText;
  for (const token of cityTokens) {
    if (!token || token.includes(" ")) continue;
    const regex = new RegExp(
      `\\b${escapeRegExp(token)}\\s+(?:kucesi|kuc|prospekti|pr|yolu|sossesi|dongesi)\\b`,
      "g",
    );
    cleaned = cleaned.replace(regex, " ");
  }
  return cleaned.replace(/\s+/g, " ").trim();
}

function containsTokenPhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

function resolveSingleLocationText(rawText: string): ResolvedLocationText {
  const norm = normalizeAzText(rawText);
  if (!norm) {
    return resolveLocationFromText("");
  }

  const streetCleanedNorm = stripStreetQualifiedCityTokens(norm);
  const hasExplicitBaku =
    containsTokenPhrase(streetCleanedNorm, "baki") ||
    containsTokenPhrase(streetCleanedNorm, "baku") ||
    containsTokenPhrase(streetCleanedNorm, "baki seheri");

  // Check regional cities first when Baku is NOT explicitly stated as the city,
  // preventing homonyms like "Gəncə şəhəri, Nizami küçəsi" from matching Baku's Nizami küçəsi.
  if (!hasExplicitBaku) {
    for (const region of REGION_CITIES) {
      // Allow Abşeron/Masazır to flow through standard micro-district resolution
      if (region.slug === "xirdalan-abseron") continue;
      const candidates = [region.nameAz, ...region.aliases];
      for (const c of candidates) {
        const cNorm = normalizeAzText(c);
        if (cNorm && containsTokenPhrase(streetCleanedNorm, cNorm)) {
          return {
            citySlug: region.slug,
            cityNameAz: region.nameAz,
            districtSlug: null,
            districtNameAz: null,
            microDistrictSlug: null,
            microDistrictNameAz: null,
            matchedBy: "region",
            confidence: 0.86,
          };
        }
      }
    }
  }

  return resolveLocationFromText(streetCleanedNorm);
}

export function resolveLocationFromListingText(
  structuredLocationText: string | undefined,
  fullText: string,
): ResolvedLocationText {
  const structured = structuredLocationText
    ? sanitizePlainText(structuredLocationText)
    : "";
  const full = sanitizePlainText(fullText);

  if (structured) {
    const firstPass = resolveSingleLocationText(structured);
    if (firstPass.matchedBy !== null) {
      // If structured text only gave generic "baki", try refining district/micro from fullText
      if (
        firstPass.citySlug === "baki" &&
        !firstPass.districtSlug &&
        !firstPass.microDistrictSlug &&
        full
      ) {
        const refined = resolveSingleLocationText(full);
        if (
          refined.citySlug === "baki" &&
          (refined.districtSlug || refined.microDistrictSlug)
        ) {
          return refined;
        }
      }
      return firstPass;
    }
  }

  return resolveSingleLocationText(full);
}

function collectJsonLdNodes(parsed: unknown, out: Record<string, unknown>[]) {
  if (!parsed || typeof parsed !== "object") return;
  if (Array.isArray(parsed)) {
    for (const item of parsed) collectJsonLdNodes(item, out);
    return;
  }
  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj["@graph"])) {
    for (const item of obj["@graph"]) collectJsonLdNodes(item, out);
  }
  out.push(obj);
}

function nodeMatchesRealEstateSchema(node: Record<string, unknown>): boolean {
  const rawType = node["@type"];
  const types = Array.isArray(rawType)
    ? rawType.map(String)
    : typeof rawType === "string"
      ? [rawType]
      : [];
  const targetTypes = [
    "offer",
    "product",
    "residence",
    "realestatelisting",
    "apartment",
    "house",
    "singlefamilyresidence",
    "accommodation",
  ];
  return types.some((t) => targetTypes.includes(t.toLowerCase()));
}

export function parseListingContent(
  htmlOrText: string,
  sourceUrl?: string,
): ParsedListingResult {
  const rawInput = typeof htmlOrText === "string" ? htmlOrText : "";
  const looksLikeHtml = /<[a-z][\s\S]*>/i.test(rawInput);

  const $ = cheerio.load(looksLikeHtml ? rawInput : `<p>${rawInput}</p>`);

  const input: Partial<ValuationInput> = {};
  const fieldConfidence: Record<string, number> = {};
  const imageCandidates: string[] = [];
  const warningsAz: string[] = [];

  let askingPriceAzn: number | undefined;
  let title: string | undefined;
  const kvLocations: string[] = [];
  const nextDataLocations: string[] = [];
  const jsonLdAddresses: string[] = [];
  const jsonLdTitles: string[] = [];
  const jsonLdDescriptions: string[] = [];
  let isRental = false;
  let priceRawText: string | undefined;

  const setField = <K extends keyof ValuationInput>(
    key: K,
    val: ValuationInput[K] | undefined,
    confidence: number,
  ) => {
    if (val === undefined) return;
    if (input[key] === undefined) {
      input[key] = val;
      fieldConfidence[key] = confidence;
    }
  };

  // ---------------------------------------------------------------------------
  // Layer 1: JSON-LD
  // ---------------------------------------------------------------------------
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).html();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson);
      const nodes: Record<string, unknown>[] = [];
      collectJsonLdNodes(parsed, nodes);

      for (const node of nodes) {
        if (!nodeMatchesRealEstateSchema(node)) continue;

        const nodeTitle =
          typeof node.name === "string"
            ? sanitizeAndStripPromptInjection(node.name)
            : typeof node.headline === "string"
              ? sanitizeAndStripPromptInjection(node.headline)
              : "";
        if (nodeTitle) {
          if (!title) title = nodeTitle;
          jsonLdTitles.push(nodeTitle);
        }

        if (typeof node.description === "string") {
          const desc = sanitizeAndStripPromptInjection(node.description);
          if (desc) jsonLdDescriptions.push(desc);
        }

        // Price from offers or direct price
        const offers = Array.isArray(node.offers)
          ? (node.offers[0] as Record<string, unknown> | undefined)
          : (node.offers as Record<string, unknown> | undefined);

        const priceSource = offers ?? node;
        const currency = String(priceSource.priceCurrency ?? "").toUpperCase();
        if (!currency || currency === "AZN" || currency === "₼") {
          const p = parseAznPriceNumber(
            priceSource.price ?? priceSource.lowPrice,
          );
          if (p && askingPriceAzn === undefined) {
            askingPriceAzn = p;
            fieldConfidence.askingPriceAzn = 0.95;
          }
        }

        const unitText = String(
          (priceSource.priceSpecification as Record<string, unknown> | undefined)
            ?.unitText ?? "",
        ).toLowerCase();
        if (unitText && /(?:ay|month|mon|day|gün|gun)/i.test(unitText)) {
          isRental = true;
        }

        // Images
        const imgs = Array.isArray(node.image)
          ? node.image
          : node.image
            ? [node.image]
            : [];
        for (const img of imgs) {
          if (typeof img === "string") {
            imageCandidates.push(img);
          } else if (img && typeof img === "object") {
            const urlVal = (img as Record<string, unknown>).url;
            if (typeof urlVal === "string") imageCandidates.push(urlVal);
          }
        }

        // Address
        if (node.address && typeof node.address === "object") {
          const addr = node.address as Record<string, unknown>;
          const addrStr = [
            addr.addressRegion,
            addr.addressLocality,
            addr.streetAddress,
          ]
            .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
            .map((v) => sanitizeAndStripPromptInjection(v))
            .filter(Boolean)
            .join(", ");
          if (addrStr) jsonLdAddresses.push(addrStr);
        }

        // FloorSize / Rooms
        const floorSize = node.floorSize as
          | Record<string, unknown>
          | number
          | string
          | undefined;
        const areaVal =
          floorSize && typeof floorSize === "object"
            ? parseDecimalNumber(floorSize.value)
            : parseDecimalNumber(floorSize);
        if (areaVal && areaVal >= 10 && areaVal <= 5000) {
          setField("areaSqm", areaVal, 0.95);
        }

        const roomsVal = parseIntNumber(node.numberOfRooms);
        if (roomsVal && roomsVal >= 1 && roomsVal <= 30) {
          setField("rooms", roomsVal, 0.95);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  // ---------------------------------------------------------------------------
  // Layer 2: __NEXT_DATA__ (lalafo.az & Next.js portals)
  // ---------------------------------------------------------------------------
  const nextDataRaw = $('script#__NEXT_DATA__').html();
  if (nextDataRaw) {
    try {
      const nextJson = JSON.parse(nextDataRaw) as Record<string, unknown>;
      const pageProps = (nextJson.props as Record<string, unknown> | undefined)
        ?.pageProps as Record<string, unknown> | undefined;
      const ad = (pageProps?.ad ??
        pageProps?.adDetail ??
        pageProps?.listing) as Record<string, unknown> | undefined;

      if (ad && typeof ad === "object") {
        if (!title && typeof ad.title === "string") {
          title = sanitizeAndStripPromptInjection(ad.title);
        }

        const adCurrency = String(ad.currency ?? "AZN").toUpperCase();
        if (adCurrency === "AZN" || adCurrency === "₼" || adCurrency === "") {
          const p = parseAznPriceNumber(ad.price);
          if (p && askingPriceAzn === undefined) {
            askingPriceAzn = p;
            fieldConfidence.askingPriceAzn = 0.95;
          }
        }

        if (ad.is_rent === true || ad.action === "rent") {
          isRental = true;
        }

        const locBits = [ad.city, ad.district, ad.microDistrict, ad.address]
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .map((v) => sanitizeAndStripPromptInjection(v))
          .filter(Boolean)
          .join(", ");
        if (locBits) nextDataLocations.push(locBits);

        if (typeof ad.propertyType === "string") {
          setField("propertyType", mapPropertyType(ad.propertyType), 0.95);
        }
        const roomsVal = parseIntNumber(ad.rooms);
        if (roomsVal && roomsVal >= 1 && roomsVal <= 30) {
          setField("rooms", roomsVal, 0.95);
        }
        const areaVal = parseDecimalNumber(ad.area ?? ad.areaSqm);
        if (areaVal && areaVal >= 10 && areaVal <= 5000) {
          setField("areaSqm", areaVal, 0.95);
        }
        const floorVal = parseIntNumber(ad.floor);
        if (floorVal !== undefined && floorVal >= -1 && floorVal !== 0 && floorVal <= 60) {
          setField("floor", floorVal, 0.95);
        }
        const totalFloorsVal = parseIntNumber(ad.totalFloors);
        if (totalFloorsVal && totalFloorsVal >= 1 && totalFloorsVal <= 60) {
          setField("totalFloors", totalFloorsVal, 0.95);
        }
        if (typeof ad.document === "string") {
          setField("documentType", mapDocumentType(ad.document), 0.95);
        }
        if (typeof ad.repair === "string") {
          setField("repairLevel", mapRepairLevel(ad.repair, false), 0.95);
        }

        // lalafo params[] array
        if (Array.isArray(ad.params)) {
          for (const param of ad.params) {
            if (!param || typeof param !== "object") continue;
            const pObj = param as Record<string, unknown>;
            const k = normalizeAzText(String(pObj.name ?? ""));
            const v = sanitizePlainText(String(pObj.value ?? ""));
            if (!k || !v) continue;
            if (k.includes("otaq")) {
              const r = parseIntNumber(v);
              if (r && r >= 1 && r <= 30) setField("rooms", r, 0.92);
            } else if (k.includes("sahe")) {
              const a = parseDecimalNumber(v);
              if (a && a >= 10 && a <= 5000) setField("areaSqm", a, 0.92);
            } else if (k.includes("mertebe")) {
              const m = v.match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
              if (m) {
                setField("floor", Number(m[1]), 0.92);
                setField("totalFloors", Number(m[2]), 0.92);
              }
            } else if (k.includes("sened") || k.includes("kupca")) {
              setField("documentType", mapDocumentType(v), 0.92);
            } else if (k.includes("temir")) {
              setField("repairLevel", mapRepairLevel(v, false), 0.92);
            }
          }
        }

        if (Array.isArray(ad.images)) {
          for (const img of ad.images) {
            if (typeof img === "string") {
              imageCandidates.push(img);
            } else if (img && typeof img === "object") {
              const rec = img as Record<string, unknown>;
              if (typeof rec.original_url === "string") {
                imageCandidates.push(rec.original_url);
              } else if (typeof rec.url === "string") {
                imageCandidates.push(rec.url);
              }
            }
          }
        }
      }
    } catch {
      // Ignore malformed __NEXT_DATA__
    }
  }

  // ---------------------------------------------------------------------------
  // Layer 3: OpenGraph + Portal DOM Selectors (before stripping scripts/tags)
  // ---------------------------------------------------------------------------
  const ogTitle = sanitizeAndStripPromptInjection(
    $('meta[property="og:title"]').attr("content"),
  );
  const ogDesc = sanitizeAndStripPromptInjection(
    $('meta[property="og:description"]').attr("content") ??
      $('meta[name="description"]').attr("content"),
  );
  const docTitle = sanitizeAndStripPromptInjection($("title").first().text());
  const h1Title = sanitizeAndStripPromptInjection($("h1").first().text());

  if (!title) {
    title = ogTitle || h1Title || docTitle || undefined;
  }

  const ogImg = $('meta[property="og:image"]').attr("content");
  if (ogImg) imageCandidates.push(ogImg);
  const twImg = $('meta[name="twitter:image"]').attr("content");
  if (twImg) imageCandidates.push(twImg);

  $("img").each((_, el) => {
    const src =
      $(el).attr("src") ??
      $(el).attr("data-src") ??
      $(el).attr("data-original");
    if (src) imageCandidates.push(src);
  });

  // Remove unsafe / non-content tags before extracting DOM text
  $("script, style, noscript, iframe, svg, template").remove();

  // Targeted DOM price selectors (extracted BEFORE body text to defeat prompt injection)
  const priceSelectors = [
    ".price-val",
    ".price_value",
    ".price",
    '[itemprop="price"]',
    ".product-price",
    ".item-price",
    ".listing-price",
    ".ad-price",
  ];
  for (const sel of priceSelectors) {
    const el = $(sel).first();
    if (!el.length) continue;
    const rawPriceText = sanitizePlainText(
      el.attr("content") ?? el.text(),
    );
    if (!rawPriceText) continue;
    priceRawText = rawPriceText;
    if (/\d[\d\s.,]*\s*(?:azn|₼|manat)?\s*\/\s*(?:ay|gün|gun|sutka)\b/i.test(rawPriceText)) {
      isRental = true;
    }
    if (askingPriceAzn === undefined) {
      const p = parseAznPriceNumber(rawPriceText);
      if (p && p >= 1) {
        askingPriceAzn = p;
        fieldConfidence.askingPriceAzn = 0.88;
      }
    }
    break;
  }

  // Extract structured KV pairs from portal lists & tables
  const kvPairs: Array<{ key: string; val: string }> = [];

  $("ul.parameters li, .parameters li, .item-properties li, .params-list li, .attributes li").each(
    (_, el) => {
      const text = sanitizePlainText($(el).text());
      const colonIdx = text.indexOf(":");
      if (colonIdx > 0) {
        kvPairs.push({
          key: text.slice(0, colonIdx).trim(),
          val: text.slice(colonIdx + 1).trim(),
        });
      }
    },
  );

  $("table.properties tr, tr.property, table tr").each((_, el) => {
    const cells = $(el).find("th, td");
    if (cells.length >= 2) {
      const k = sanitizePlainText(cells.eq(0).text());
      const v = sanitizePlainText(cells.eq(1).text());
      if (k && v) {
        kvPairs.push({ key: k, val: v });
      }
    }
  });

  $("dl dt").each((_, el) => {
    const k = sanitizePlainText($(el).text());
    const v = sanitizePlainText($(el).next("dd").text());
    if (k && v) {
      kvPairs.push({ key: k, val: v });
    }
  });

  let kvGenericRepairVar = false;

  for (const { key, val } of kvPairs) {
    const kNorm = normalizeAzText(key);
    const vNorm = normalizeAzText(val);
    if (!kNorm || !vNorm) continue;

    if (kNorm.includes("kateqoriya") || kNorm.includes("emlak novu") || kNorm === "nov") {
      setField("propertyType", mapPropertyType(val), 0.88);
    } else if (kNorm.includes("layihe")) {
      setField("buildingProject", mapBuildingProject(val), 0.88);
    } else if (kNorm.includes("torpaq")) {
      const sot = parseDecimalNumber(val);
      if (sot && sot >= 0.5 && sot <= 200) setField("landSot", sot, 0.88);
    } else if (
      (kNorm.includes("cixaris") || kNorm.includes("kupca") || kNorm.includes("xalis")) &&
      kNorm.includes("sahe")
    ) {
      const d = parseDecimalNumber(val);
      if (d && d >= 8 && d <= 5000) setField("deedAreaSqm", d, 0.88);
    } else if (
      kNorm.includes("eyvan") ||
      kNorm.includes("balkon") ||
      kNorm.includes("lodciya")
    ) {
      const b = parseDecimalNumber(val);
      if (b !== undefined && b >= 0 && b <= 500) setField("balconyAreaSqm", b, 0.84);
    } else if (kNorm.includes("sahe")) {
      const a = parseDecimalNumber(val);
      if (a && a >= 10 && a <= 5000) setField("areaSqm", a, 0.88);
    } else if (kNorm.includes("otaq")) {
      const r = parseIntNumber(val);
      if (r && r >= 1 && r <= 30) setField("rooms", r, 0.88);
    } else if (kNorm === "mertebe" || kNorm.includes("mertebe")) {
      const slashMatch = val.match(/(-?\d{1,2})\s*\/\s*(\d{1,2})/);
      if (slashMatch) {
        const fl = Number(slashMatch[1]);
        const tot = Number(slashMatch[2]);
        if (fl >= -1 && fl !== 0 && fl <= tot && tot <= 60) {
          setField("floor", fl, 0.88);
          setField("totalFloors", tot, 0.88);
        }
      } else if (kNorm.includes("umumi") || kNorm.includes("sayi")) {
        const tot = parseIntNumber(val);
        if (tot && tot >= 1 && tot <= 60) setField("totalFloors", tot, 0.88);
      } else {
        const fl = parseIntNumber(val);
        if (fl !== undefined && fl >= -1 && fl !== 0 && fl <= 60) {
          setField("floor", fl, 0.85);
        }
      }
    } else if (kNorm.includes("cixaris") || kNorm.includes("kupca")) {
      if (/\b(?:var|beli|he)\b/.test(vNorm)) {
        setField("documentType", "cixaris", 0.88);
      } else if (/\b(?:yox|yoxdur|xeyr)\b/.test(vNorm)) {
        setField("documentType", "muqavile", 0.85);
      }
    } else if (kNorm.includes("sened")) {
      setField("documentType", mapDocumentType(val), 0.88);
    } else if (kNorm.includes("temir")) {
      const specific = mapRepairLevel(val, false);
      if (specific) {
        setField("repairLevel", specific, 0.88);
      } else if (/\b(?:var|beli)\b/.test(vNorm)) {
        kvGenericRepairVar = true;
      }
    } else if (
      kNorm.includes("unvan") ||
      kNorm.includes("yerlesme") ||
      kNorm.includes("rayon") ||
      kNorm.includes("seher")
    ) {
      const cleanedLoc = stripPromptInjection(val);
      if (cleanedLoc) kvLocations.push(cleanedLoc);
    } else if (kNorm.includes("esya") || kNorm.includes("mebel")) {
      if (/\b(?:var|beli|esyali)\b/.test(vNorm)) {
        setField("isFurnished", true, 0.85);
      } else if (/\b(?:yox|yoxdur|esyasiz)\b/.test(vNorm)) {
        setField("isFurnished", false, 0.85);
      }
    } else if (kNorm.includes("ipoteka")) {
      if (/\b(?:var|beli|yararli)\b/.test(vNorm)) {
        setField("isMortgageEligible", true, 0.85);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Layer 4: Normalized Azerbaijani Text Regexes & Homonym-Safe Location
  // ---------------------------------------------------------------------------
  // Preserve block boundaries & newlines BEFORE stripPromptInjection so
  // newline/<div>-separated injections without a period never swallow listing text.
  const rawBodyText = sanitizeTextPreservingNewlines(
    extractTextWithBlockNewlines($),
  );
  const cleanedBodyText = stripPromptInjection(rawBodyText);
  const cleanedOgDesc = ogDesc;
  const cleanedTitle = stripPromptInjection(title ?? (ogTitle || h1Title || docTitle));

  const combinedTextForExtraction = [
    cleanedTitle,
    cleanedOgDesc,
    kvPairs.map((kv) => `${kv.key}: ${kv.val}`).join(". "),
    cleanedBodyText,
  ]
    .filter(Boolean)
    .join(" — ");

  // Rental detection
  if (!isRental) {
    isRental = detectRentalSignals(
      cleanedTitle,
      priceRawText,
      cleanedBodyText,
      sourceUrl,
    );
  }

  // Location resolution (explicit address -> og:title -> JSON-LD name/headline -> h1/title -> descriptions -> full body)
  const structuredLocationParts = Array.from(
    new Set(
      [
        ...kvLocations,
        ...nextDataLocations,
        ...jsonLdAddresses,
        ogTitle,
        ...jsonLdTitles,
        h1Title,
        docTitle,
        cleanedOgDesc,
        ...jsonLdDescriptions,
      ].filter(Boolean),
    ),
  );

  const structuredLocStr = structuredLocationParts.join(", ");
  const resolvedLoc = resolveLocationFromListingText(
    structuredLocStr,
    combinedTextForExtraction,
  );

  if (resolvedLoc.citySlug) {
    setField("cityOrRegion", resolvedLoc.citySlug, resolvedLoc.confidence);
    if (resolvedLoc.districtSlug) {
      setField("district", resolvedLoc.districtSlug, resolvedLoc.confidence);
    }
    if (resolvedLoc.microDistrictSlug) {
      setField(
        "microDistrict",
        resolvedLoc.microDistrictSlug,
        resolvedLoc.confidence,
      );
    }
  }

  const streetMatch = resolveStreetProfile(
    `${structuredLocStr} ${sourceUrl ?? ""} ${combinedTextForExtraction}`,
    resolvedLoc.districtSlug,
  );
  if (streetMatch) {
    setField("streetAddress", streetMatch.labelAz, 0.85);
    if (!input.microDistrict && streetMatch.microDistrictSlug) {
      setField("microDistrict", streetMatch.microDistrictSlug, 0.84);
    }
  }

  // Property type & building project regex fallback
  if (!input.propertyType) {
    const pt = mapPropertyType(combinedTextForExtraction);
    if (pt) setField("propertyType", pt, 0.78);
  }
  if (!input.buildingProject) {
    const bp = mapBuildingProject(combinedTextForExtraction);
    if (bp) {
      setField("buildingProject", bp, 0.8);
      if (!input.propertyType) {
        setField("propertyType", "kohne_tikili", 0.78);
      }
    }
  }

  // Area regex fallback
  if (input.areaSqm === undefined) {
    const areaMatch = combinedTextForExtraction.match(
      /(\d+(?:[.,]\d+)?)\s*(?:m²|m2|kv\.?\s*m|kvadrat)/i,
    );
    if (areaMatch) {
      const a = parseDecimalNumber(areaMatch[1]);
      if (a && a >= 10 && a <= 5000) setField("areaSqm", a, 0.78);
    }
  }

  // Land sot regex fallback
  if (input.landSot === undefined) {
    const sotMatch = combinedTextForExtraction.match(
      /(\d+(?:[.,]\d+)?)\s*sot\b/i,
    );
    if (sotMatch) {
      const s = parseDecimalNumber(sotMatch[1]);
      if (s && s >= 0.5 && s <= 200) setField("landSot", s, 0.78);
    }
  }

  // Rooms regex fallback
  if (input.rooms === undefined) {
    const roomsMatch = combinedTextForExtraction.match(
      /(\d{1,2})\s*(?:otaql[ıi]|otaq)(?=\s|$|[.,;:!?/])/i,
    );
    if (roomsMatch) {
      const r = Number(roomsMatch[1]);
      if (r >= 1 && r <= 30) setField("rooms", r, 0.78);
    }
  }

  // Floor / TotalFloors regex fallback
  if (input.floor === undefined || input.totalFloors === undefined) {
    const floorMatch = combinedTextForExtraction.match(
      /(?:mərtəbə[:\s]*)?(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*(?:-?(?:ci|cu|cü|cı))?\s*mərtəbə)?/i,
    );
    if (floorMatch) {
      const fl = Number(floorMatch[1]);
      const tot = Number(floorMatch[2]);
      if (fl >= 1 && fl <= tot && tot <= 60) {
        setField("floor", fl, 0.78);
        setField("totalFloors", tot, 0.78);
      }
    } else {
      const wordedFloor = combinedTextForExtraction.match(
        /(\d{1,2})\s*(?:-?(?:ci|cu|cü|cı))?\s*mərtəbəli\s*(?:binan[ıi]n\s*)?(\d{1,2})\s*(?:-?(?:ci|cu|cü|cı))?\s*mərtəbəsi/i,
      );
      if (wordedFloor) {
        const tot = Number(wordedFloor[1]);
        const fl = Number(wordedFloor[2]);
        if (fl >= 1 && fl <= tot && tot <= 60) {
          setField("floor", fl, 0.75);
          setField("totalFloors", tot, 0.75);
        }
      }
    }
  }

  // Document type regex fallback (never default silently to cixaris)
  if (input.documentType === undefined) {
    const doc = mapDocumentType(combinedTextForExtraction);
    if (doc) {
      setField("documentType", doc, 0.76);
    } else {
      input.documentType = "namelum";
      fieldConfidence.documentType = 0.3;
    }
  }

  // Repair level regex fallback (specific tiers in og:description/title override generic "Təmir: var")
  if (input.repairLevel === undefined) {
    const specificRepair = mapRepairLevel(
      `${cleanedTitle} ${cleanedOgDesc} ${cleanedBodyText}`,
      false,
    );
    if (specificRepair) {
      setField("repairLevel", specificRepair, 0.78);
    } else if (kvGenericRepairVar) {
      setField("repairLevel", "yaxsi", 0.65);
    } else {
      input.repairLevel = "orta";
      fieldConfidence.repairLevel = 0.3;
    }
  }

  // Furnished fallback
  if (input.isFurnished === undefined) {
    const normCombined = normalizeAzText(combinedTextForExtraction);
    if (/\b(?:esyasiz|mebelsiz)\b/.test(normCombined)) {
      setField("isFurnished", false, 0.75);
    } else if (/\b(?:esyali|mebelli)\b/.test(normCombined)) {
      setField("isFurnished", true, 0.75);
    }
  }

  // Deed area (Çıxarışda xalis sahə), balcony area & area profile detection
  if (input.deedAreaSqm === undefined && input.areaSqm !== undefined) {
    const deedMatch = combinedTextForExtraction.match(
      /(?:kup[çc]ada|çıxarışda|cixarisda|sənəddə|senedde|xalis\s+sah[əe](?:si)?)\s*[:\-–]?\s*(\d{1,4}(?:[.,]\d+)?)\s*(?:m²|m2|kv)/i,
    );
    if (deedMatch) {
      const d = parseDecimalNumber(deedMatch[1]);
      if (d && d >= 8 && d < input.areaSqm) {
        setField("deedAreaSqm", d, 0.86);
      }
    }
  } else if (
    input.deedAreaSqm !== undefined &&
    input.areaSqm !== undefined &&
    input.deedAreaSqm >= input.areaSqm
  ) {
    delete input.deedAreaSqm;
  }

  if (input.balconyAreaSqm === undefined && input.areaSqm !== undefined) {
    const balconyMatch = combinedTextForExtraction.match(
      /(?:eyvan|balkon|lodciya|terras)\s*(?:sah[əe]si)?\s*[:\-–]?\s*(\d{1,3}(?:[.,]\d+)?)\s*(?:m²|m2|kv)/i,
    );
    if (balconyMatch) {
      const b = parseDecimalNumber(balconyMatch[1]);
      if (b && b > 0 && b < input.areaSqm * 0.6) {
        setField("balconyAreaSqm", b, 0.8);
      }
    }
  } else if (
    input.balconyAreaSqm !== undefined &&
    input.areaSqm !== undefined &&
    input.balconyAreaSqm >= input.areaSqm * 0.6
  ) {
    delete input.balconyAreaSqm;
  }

  if (!input.areaProfile) {
    const normAreaHint = normalizeAzText(combinedTextForExtraction);
    if (
      /mtk\s*muqavile|colden[\s-]*cole|muqavile sahesi/.test(normAreaHint) ||
      (input.propertyType === "yeni_tikili" && input.documentType === "muqavile")
    ) {
      input.areaProfile = "mtk_muqavile";
    } else if (
      input.propertyType === "yeni_tikili" ||
      input.propertyType === "kohne_tikili"
    ) {
      input.areaProfile = "elan_umumi";
    } else {
      input.areaProfile = "cixaris_xalis";
    }
  }

  // Price regex fallback (strictly after prompt-injection stripping, and NOT if rental)
  if (askingPriceAzn === undefined && !isRental) {
    const priceMatch = combinedTextForExtraction.match(
      /(\d{1,3}(?:[\s\u00A0.,]\d{3})+|\d{4,9})\s*(?:azn|₼|manat)(?=\s|$|[.,;:!?/])/i,
    );
    if (priceMatch) {
      const p = parseAznPriceNumber(priceMatch[0]);
      if (p && p >= 5000 && p <= 50_000_000) {
        askingPriceAzn = p;
        fieldConfidence.askingPriceAzn = 0.72;
      }
    }
  }

  // Sanitize & deduplicate extracted image URLs
  const extractedImageUrls: string[] = [];
  const seenImages = new Set<string>();
  for (const rawImg of imageCandidates) {
    const safeUrl = sanitizeImageCandidate(rawImg, sourceUrl);
    if (safeUrl && !seenImages.has(safeUrl)) {
      seenImages.add(safeUrl);
      extractedImageUrls.push(safeUrl);
      if (extractedImageUrls.length >= 10) break;
    }
  }

  // Rental warning & askingPriceAzn suppression
  let rentalWarningAz: string | undefined;
  if (isRental) {
    askingPriceAzn = undefined;
    delete fieldConfidence.askingPriceAzn;
    rentalWarningAz = "Bu elan satış deyil, kirayə elanıdır";
    warningsAz.push(rentalWarningAz);
  }

  if (input.documentType === "namelum") {
    warningsAz.push(
      "Elanda çıxarış/sənəd növü dəqiq göstərilməyib; təxmini bazar orta əmsalı tətbiq olundu.",
    );
  }

  const hasCoreFields =
    Boolean(input.cityOrRegion) &&
    typeof input.areaSqm === "number" &&
    typeof input.rooms === "number" &&
    Boolean(input.propertyType);

  const sourcePortal = detectSourcePortal(sourceUrl, combinedTextForExtraction);

  return {
    input,
    askingPriceAzn,
    isRental,
    rentalWarningAz,
    extractedImageUrls,
    fieldConfidence,
    title: cleanedTitle || undefined,
    sourcePortal,
    parseStatus: hasCoreFields ? "OK" : "PARSE_PARTIAL",
    warningsAz,
  };
}
