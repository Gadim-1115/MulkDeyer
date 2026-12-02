import type {
  BuildingProjectType,
  DocumentType,
  FurnitureBrandTier,
  FurnitureCategory,
  FurnitureCondition,
  HeatingType,
  ParkingType,
  PropertyType,
  RepairLevel,
  ViewType,
} from "@/types/valuation";

export function formatAzn(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const grouped = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  return `${sign}${grouped}\u00A0₼`;
}

export function formatSignedAzn(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  if (safe === 0) return "0\u00A0₼";
  const prefix = safe > 0 ? "+\u00A0" : "-\u00A0";
  const grouped = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  return `${prefix}${grouped}\u00A0₼`;
}

export function formatAzNumber(value: number, maxDecimals = 1): string {
  if (!Number.isFinite(value)) return "0";
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round(value * factor) / factor;
  const [intPart, decPart] = rounded.toFixed(maxDecimals).split(".");
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  const trimmedDec = decPart ? decPart.replace(/0+$/, "") : "";
  return trimmedDec ? `${groupedInt},${trimmedDec}` : groupedInt;
}

export const PROPERTY_TYPE_LABELS_AZ: Record<PropertyType, string> = {
  yeni_tikili: "Yeni tikili",
  kohne_tikili: "Köhnə tikili",
  heyet_evi: "Həyət evi",
  bag_evi: "Bağ evi",
  ofis_kommersiya: "Ofis / Kommersiya",
};

export const BUILDING_PROJECT_LABELS_AZ: Record<BuildingProjectType, string> = {
  stalinka: "Stalinka",
  minsk: "Minsk layihəsi",
  leninqrad: "Leninqrad layihəsi",
  kiyev: "Kiyev layihəsi",
  eksperimental: "Eksperimental layihə",
  xrusov: "Xruşşov layihəsi",
};

export const DOCUMENT_TYPE_LABELS_AZ: Record<DocumentType, string> = {
  cixaris: "Çıxarış (Kupça)",
  muqavile: "Müqavilə / Order",
  belediyye: "Bələdiyyə sənədi",
  senedsiz: "Sənədsiz",
  namelum: "Qeyd olunmayıb",
};

export const REPAIR_LEVEL_LABELS_AZ: Record<RepairLevel, string> = {
  temirsiz: "Təmirsiz (Pod mayak)",
  orta: "Orta təmirli",
  yaxsi: "Yaxşı təmirli",
  ela_dizayner: "Əla / Dizayner təmiri",
};

export const HEATING_TYPE_LABELS_AZ: Record<HeatingType, string> = {
  kombi: "Kombi sistemi",
  merkezi: "Mərkəzi istilik",
  kondisioner: "Kondisioner / Elektrik",
  yoxdur: "İstilik sistemi yoxdur",
};

export const VIEW_TYPE_LABELS_AZ: Record<ViewType, string> = {
  seher_heyet: "Şəhər / Həyət mənzərəsi",
  park: "Park mənzərəsi",
  deniz: "Dəniz mənzərəsi",
};

export const PARKING_TYPE_LABELS_AZ: Record<ParkingType, string> = {
  yoxdur: "Parkinq yoxdur",
  heyet_parkinq: "Həyət parkinqi",
  yeralti_qaraj: "Yeraltı qaraj",
};

export const AREA_PROFILE_LABELS_AZ: Record<
  "cixaris_xalis" | "elan_umumi" | "mtk_muqavile",
  string
> = {
  cixaris_xalis: "Çıxarışdakı rəsmi (xalis) sahə",
  elan_umumi: "Elanda qeyd olunan ümumi sahə",
  mtk_muqavile: "MTK müqavilə / çöl-perimetr sahəsi (eyvan daxil)",
};

export const FURNITURE_CATEGORY_LABELS_AZ: Record<FurnitureCategory, string> = {
  metbex: "Mətbəx mebeli və texnikası",
  qonaq_otagi: "Qonaq otağı mebeli",
  yataq_otagi: "Yataq otağı dəsti",
  meiset_texnikasi: "Məişət texnikası",
  kombi_istilik: "Kombi və istilik avadanlığı",
  ofis_diger: "Ofis / Digər əşyalar",
};

export const FURNITURE_BRAND_LABELS_AZ: Record<FurnitureBrandTier, string> = {
  ekonom: "Ekonom",
  standart: "Standart",
  premium: "Premium",
};

export const FURNITURE_CONDITION_LABELS_AZ: Record<FurnitureCondition, string> = {
  yeni_ela: "Yeni / Əla",
  yaxsi: "Yaxşı",
  orta: "Orta",
  kohne_temire_ehtiyacli: "Köhnə / Təmirə ehtiyaclı",
};

const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;

function toBakuDateParts(value: string | Date): {
  day: string;
  month: string;
  year: number;
  hours: string;
  minutes: string;
} {
  const ms = typeof value === "string" ? Date.parse(value) : value.getTime();
  const d = new Date((Number.isFinite(ms) ? ms : 0) + BAKU_OFFSET_MS);
  return {
    day: String(d.getUTCDate()).padStart(2, "0"),
    month: String(d.getUTCMonth() + 1).padStart(2, "0"),
    year: d.getUTCFullYear(),
    hours: String(d.getUTCHours()).padStart(2, "0"),
    minutes: String(d.getUTCMinutes()).padStart(2, "0"),
  };
}

export function formatBakuDate(value: string | Date): string {
  const p = toBakuDateParts(value);
  return `${p.day}.${p.month}.${p.year}`;
}

export function formatBakuDateTime(value: string | Date): string {
  const p = toBakuDateParts(value);
  return `${p.day}.${p.month}.${p.year} ${p.hours}:${p.minutes}`;
}
