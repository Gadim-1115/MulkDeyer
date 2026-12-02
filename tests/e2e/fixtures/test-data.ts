export type PropertyTypeEnum =
  | "yeni_tikili"
  | "kohne_tikili"
  | "heyet_evi"
  | "bag_evi"
  | "ofis_kommersiya";

export type DocumentTypeEnum =
  | "cixaris"
  | "muqavile"
  | "belediyye"
  | "senedsiz";

export type RepairLevelEnum =
  | "temirsiz"
  | "orta"
  | "yaxsi"
  | "ela_dizayner";

export type KohneTikiliSubtypeEnum =
  | "stalinka"
  | "minsk"
  | "leninqrad"
  | "kiyev"
  | "eksperimental"
  | "xrusov";

export type FurnitureCategoryEnum =
  | "metbex"
  | "qonaq_otagi"
  | "yataq_otagi"
  | "meiset_texnikasi"
  | "kombi_istilik"
  | "ofis_diger";

export type BrandTierEnum = "ekonom" | "standart" | "premium";

export type FurnitureConditionEnum =
  | "yeni_ela"
  | "yaxsi"
  | "orta"
  | "kohne_temire_ehtiyacli";

export interface FurnitureItemInput {
  category: FurnitureCategoryEnum;
  brandTier: BrandTierEnum;
  condition: FurnitureConditionEnum;
  ageYears: number;
  quantity: number;
}

export interface ManualValuationInput {
  cityOrRegion: string;
  district?: string;
  microDistrict?: string;
  metroMinutes?: number;
  propertyType: PropertyTypeEnum;
  buildingProject?: KohneTikiliSubtypeEnum;
  areaSqm: number;
  landSot?: number;
  rooms: number;
  floor?: number;
  totalFloors?: number;
  hasElevator?: boolean;
  documentType: DocumentTypeEnum;
  repairLevel: RepairLevelEnum;
  heatingType?: "kombi" | "merkezi" | "kondisioner" | "yoxdur";
  ceilingHeightM?: number;
  buildingAgeYears?: number;
  viewType?: "deniz" | "park" | "seher_heyet";
  parkingType?: "yeralti_qaraj" | "heyet_parkinq" | "yoxdur";
  isMortgageEligible?: boolean;
  isFurnished: boolean;
  quickFurnishedMode?: boolean;
  furnitureItems?: FurnitureItemInput[];
  photoIds?: string[];
}

export const BAKU_DISTRICTS = [
  "Səbail",
  "Nərimanov",
  "Nəsimi",
  "Yasamal",
  "Xətai",
  "Nizami",
  "Binəqədi",
  "Sabunçu",
  "Suraxanı",
  "Xəzər",
  "Qaradağ",
  "Pirallahı",
] as const;

export const BAKU_MICRO_DISTRICTS: Record<string, string[]> = {
  Səbail: ["İçərişəhər / Bulvar / Fəvvarələr", "Sahil m. / Nizami küç. (Torqovı)", "Badamdar", "Bayıl"],
  Nərimanov: ["Gənclik m.", "Nəriman Nərimanov m."],
  Nəsimi: ["28 May m.", "Nizami m.", "Memar Əcəmi m."],
  Yasamal: ["Elmlər Akademiyası m.", "İnşaatçılar m.", "20 Yanvar m.", "Yeni Yasamal"],
  Xətai: ["Ağ Şəhər (White City)", "Xətai m.", "Əhmədli m.", "Həzi Aslanov m."],
  Nizami: ["Qara Qarayev m.", "Neftçilər m.", "Xalqlar Dostluğu m.", "Koroğlu m."],
  Binəqədi: ["Azadlıq pr. m. / 7–8-ci mkr", "Biləcəri"],
  Sabunçu: ["Bakıxanov (Razin)", "Nardaran (Sea Breeze ətrafı)", "Zabrat / Maştağa"],
  Suraxanı: ["Yeni Günəşli"],
  Xəzər: ["Mərdəkan", "Şüvəlan", "Bilgəh"],
  Qaradağ: ["Lökbatan"],
  Pirallahı: [],
};

export const AZERBAIJAN_REGIONS = [
  "Sumqayıt",
  "Xırdalan / Abşeron",
  "Gəncə",
  "Qəbələ",
  "Şamaxı",
  "Mingəçevir",
  "Şəki",
  "Quba",
  "Lənkəran",
  "Naxçıvan",
  "İsmayıllı",
  "Xaçmaz",
  "Şirvan",
  "Yevlax",
  "Bərdə",
] as const;

export const KOHNE_TIKILI_SUBTYPES: Array<{
  value: KohneTikiliSubtypeEnum;
  label: string;
}> = [
  { value: "stalinka", label: "Stalinka" },
  { value: "minsk", label: "Minsk" },
  { value: "leninqrad", label: "Leninqrad" },
  { value: "kiyev", label: "Kiyev" },
  { value: "eksperimental", label: "Eksperimental" },
  { value: "xrusov", label: "Xruşşov" },
];

export const DOCUMENT_TYPES: Array<{ value: DocumentTypeEnum; label: string }> = [
  { value: "cixaris", label: "Çıxarış (Kupça)" },
  { value: "muqavile", label: "Müqavilə" },
  { value: "belediyye", label: "Bələdiyyə" },
  { value: "senedsiz", label: "Sənədsiz" },
];

export const REPAIR_LEVELS: Array<{ value: RepairLevelEnum; label: string }> = [
  { value: "temirsiz", label: "Təmirsiz" },
  { value: "orta", label: "Orta təmir" },
  { value: "yaxsi", label: "Yaxşı təmir" },
  { value: "ela_dizayner", label: "Əla / Dizayner" },
];

export const FURNITURE_CATEGORIES: FurnitureCategoryEnum[] = [
  "metbex",
  "qonaq_otagi",
  "yataq_otagi",
  "meiset_texnikasi",
  "kombi_istilik",
  "ofis_diger",
];

export const BRAND_TIERS: BrandTierEnum[] = ["ekonom", "standart", "premium"];

export const CONDITION_TIERS: FurnitureConditionEnum[] = [
  "yeni_ela",
  "yaxsi",
  "orta",
  "kohne_temire_ehtiyacli",
];

export function buildStandardManualInput(
  overrides: Partial<ManualValuationInput> = {},
): ManualValuationInput {
  return {
    cityOrRegion: "Bakı",
    district: "Yasamal",
    areaSqm: 90,
    rooms: 3,
    floor: 7,
    totalFloors: 16,
    hasElevator: true,
    propertyType: "yeni_tikili",
    documentType: "cixaris",
    repairLevel: "orta",
    heatingType: "kombi",
    isFurnished: false,
    ...overrides,
  };
}

export const XSS_PAYLOADS = [
  '<script>window.__xss=1</script>',
  '<img src=x onerror="window.__xss=2">',
  '<svg onload="window.__xss=3">',
];

export const SQLI_PAYLOADS = [
  "' OR '1'='1",
  "id;DROP TABLE users--",
  "estimatedPriceAzn;DROP TABLE users;--",
  "passwordHash",
];

export const SSRF_URLS = [
  "http://127.0.0.1:3000/api/health",
  "http://localhost:3000/",
  "http://[::1]:3000/",
  "http://169.254.169.254/latest/meta-data/",
  "http://10.0.0.1/",
  "http://172.16.0.1/",
  "http://192.168.1.1/",
  "http://[::ffff:127.0.0.1]/",
];

export const UNSAFE_URL_SCHEMES = [
  "javascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "file:///etc/passwd",
  "ftp://bina.az/items/1",
];

export const MASS_ASSIGNMENT_FIELDS = {
  role: "ADMIN",
  credits: 9999,
  planTier: "AGENCY",
  isActive: false,
};

export const PRICE_TAMPER_FIELDS = {
  estimatedPriceAzn: 9999999,
  propertyOnlyAzn: 1,
  creditCost: 0,
  priceAzn: 0.01,
};

export const FORBIDDEN_SECRET_PATTERNS = [
  "SESSION_SECRET",
  "ADMIN_SEED_PASSWORD",
  "PAYMENT_WEBHOOK_SECRET",
  "VISION_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "DATABASE_URL",
  "passwordHash",
  "resetTokenHash",
];
