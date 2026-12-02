import type { PropertyType } from "@/lib/db/types";

export type { PropertyType };

export type BakuDistrictSlug =
  | "sebail"
  | "nerimanov"
  | "nesimi"
  | "yasamal"
  | "xetai"
  | "nizami"
  | "bineqedi"
  | "sabuncu"
  | "suraxani"
  | "xezer"
  | "qaradag"
  | "pirallahi";

export type RegionSlug =
  | "sumqayit"
  | "xirdalan-abseron"
  | "gence"
  | "qebele"
  | "samaxi"
  | "mingecevir"
  | "seki"
  | "quba"
  | "lenkeran"
  | "naxcivan"
  | "ismayilli"
  | "xacmaz"
  | "sirvan"
  | "yevlax"
  | "berde";

export type LocationTier =
  | "Prime Center"
  | "Inner Urban"
  | "Inner/Mixed"
  | "Urban Metro Belt"
  | "Outer Urban"
  | "Suburban / Settlement"
  | "Coastal / Dacha Belt"
  | "Industrial / Peripheral"
  | "Island / Peripheral"
  | "Regional";

export interface BakuDistrictDef {
  slug: BakuDistrictSlug;
  nameAz: string;
  aliases: string[];
  yeniTikiliSqm: number;
  kohneTikiliSqm: number;
  heyetEviSqm: number;
  bagEviSqm: number;
  ofisKommersiyaSqm: number;
  landPerSotAzn: number;
  rentalYieldAnnualPct: number;
  annualTrendPct: number;
  minSpreadPct: number;
  maxSpreadPct: number;
  tier: LocationTier;
  hasMetro: boolean;
}

export interface MicroDistrictDef {
  slug: string;
  nameAz: string;
  parentCitySlug: "baki" | "xirdalan-abseron";
  parentDistrictSlug: BakuDistrictSlug | null;
  secondaryDistrictSlugs?: BakuDistrictSlug[];
  alsoShowUnderBakuAlias?: boolean;
  aliases: string[];
  yeniTikiliSqm: number;
  kohneTikiliSqm: number | null;
  landPerSotAzn: number;
  rentalYieldAnnualPct: number;
  annualTrendPct: number;
  notesAz: string;
}

export interface RegionCityDef {
  slug: RegionSlug;
  nameAz: string;
  aliases: string[];
  yeniTikiliSqm: number;
  kohneTikiliSqm: number;
  heyetEviSqm: number;
  bagEviSqm: number;
  ofisKommersiyaSqm: number;
  landPerSotAzn: number;
  rentalYieldAnnualPct: number;
  annualTrendPct: number;
  minSpreadPct: number;
  maxSpreadPct: number;
  marketDriverAz: string;
}

export const BAKU_DISTRICTS: readonly BakuDistrictDef[] = [
  {
    slug: "sebail",
    nameAz: "Səbail",
    aliases: ["sebail", "sabail", "sebayil"],
    yeniTikiliSqm: 3450,
    kohneTikiliSqm: 3150,
    heyetEviSqm: 2250,
    bagEviSqm: 2360,
    ofisKommersiyaSqm: 4100,
    landPerSotAzn: 105000,
    rentalYieldAnnualPct: 5.0,
    annualTrendPct: 8.5,
    minSpreadPct: 7,
    maxSpreadPct: 12,
    tier: "Prime Center",
    hasMetro: true,
  },
  {
    slug: "nerimanov",
    nameAz: "Nərimanov",
    aliases: ["nerimanov", "narimanov"],
    yeniTikiliSqm: 3100,
    kohneTikiliSqm: 2950,
    heyetEviSqm: 1950,
    bagEviSqm: 2050,
    ofisKommersiyaSqm: 3250,
    landPerSotAzn: 135000,
    rentalYieldAnnualPct: 5.2,
    annualTrendPct: 8.2,
    minSpreadPct: 7,
    maxSpreadPct: 12,
    tier: "Prime Center",
    hasMetro: true,
  },
  {
    slug: "nesimi",
    nameAz: "Nəsimi",
    aliases: ["nesimi", "nasimi"],
    yeniTikiliSqm: 3080,
    kohneTikiliSqm: 2880,
    heyetEviSqm: 1900,
    bagEviSqm: 2000,
    ofisKommersiyaSqm: 3300,
    landPerSotAzn: 125000,
    rentalYieldAnnualPct: 5.2,
    annualTrendPct: 8.0,
    minSpreadPct: 7,
    maxSpreadPct: 12,
    tier: "Prime Center",
    hasMetro: true,
  },
  {
    slug: "yasamal",
    nameAz: "Yasamal",
    aliases: ["yasamal"],
    yeniTikiliSqm: 2750,
    kohneTikiliSqm: 2580,
    heyetEviSqm: 1680,
    bagEviSqm: 1760,
    ofisKommersiyaSqm: 2700,
    landPerSotAzn: 70000,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 7.8,
    minSpreadPct: 7,
    maxSpreadPct: 12,
    tier: "Inner Urban",
    hasMetro: true,
  },
  {
    slug: "xetai",
    nameAz: "Xətai",
    aliases: ["xetai", "khatai", "xatai"],
    yeniTikiliSqm: 2820,
    kohneTikiliSqm: 2450,
    heyetEviSqm: 1650,
    bagEviSqm: 1750,
    ofisKommersiyaSqm: 2650,
    landPerSotAzn: 64000,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 8.4,
    minSpreadPct: 7,
    maxSpreadPct: 12,
    tier: "Inner/Mixed",
    hasMetro: true,
  },
  {
    slug: "nizami",
    nameAz: "Nizami",
    aliases: ["nizami", "nizami rayonu"],
    yeniTikiliSqm: 2560,
    kohneTikiliSqm: 2420,
    heyetEviSqm: 1500,
    bagEviSqm: 1580,
    ofisKommersiyaSqm: 2500,
    landPerSotAzn: 52000,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 7.5,
    minSpreadPct: 7,
    maxSpreadPct: 12,
    tier: "Urban Metro Belt",
    hasMetro: true,
  },
  {
    slug: "bineqedi",
    nameAz: "Binəqədi",
    aliases: ["bineqedi", "binagadi", "binegedi"],
    yeniTikiliSqm: 2520,
    kohneTikiliSqm: 2380,
    heyetEviSqm: 1320,
    bagEviSqm: 1390,
    ofisKommersiyaSqm: 2600,
    landPerSotAzn: 29000,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 7.0,
    minSpreadPct: 8,
    maxSpreadPct: 14,
    tier: "Outer Urban",
    hasMetro: true,
  },
  {
    slug: "sabuncu",
    nameAz: "Sabunçu",
    aliases: ["sabuncu", "sabunchu"],
    yeniTikiliSqm: 2280,
    kohneTikiliSqm: 2150,
    heyetEviSqm: 1180,
    bagEviSqm: 1240,
    ofisKommersiyaSqm: 2400,
    landPerSotAzn: 18000,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 6.8,
    minSpreadPct: 8,
    maxSpreadPct: 14,
    tier: "Suburban / Settlement",
    hasMetro: true,
  },
  {
    slug: "suraxani",
    nameAz: "Suraxanı",
    aliases: ["suraxani", "surakhani"],
    yeniTikiliSqm: 2050,
    kohneTikiliSqm: 1980,
    heyetEviSqm: 1080,
    bagEviSqm: 1140,
    ofisKommersiyaSqm: 2050,
    landPerSotAzn: 14000,
    rentalYieldAnnualPct: 5.8,
    annualTrendPct: 6.2,
    minSpreadPct: 8,
    maxSpreadPct: 14,
    tier: "Suburban / Settlement",
    hasMetro: false,
  },
  {
    slug: "xezer",
    nameAz: "Xəzər",
    aliases: ["xezer", "khazar", "xazar"],
    yeniTikiliSqm: 1850,
    kohneTikiliSqm: 1700,
    heyetEviSqm: 1450,
    bagEviSqm: 1550,
    ofisKommersiyaSqm: 1650,
    landPerSotAzn: 29000,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 7.2,
    minSpreadPct: 8,
    maxSpreadPct: 14,
    tier: "Coastal / Dacha Belt",
    hasMetro: false,
  },
  {
    slug: "qaradag",
    nameAz: "Qaradağ",
    aliases: ["qaradag", "garadagh", "qaradagh"],
    yeniTikiliSqm: 1550,
    kohneTikiliSqm: 1320,
    heyetEviSqm: 980,
    bagEviSqm: 1040,
    ofisKommersiyaSqm: 1900,
    landPerSotAzn: 9500,
    rentalYieldAnnualPct: 5.8,
    annualTrendPct: 5.5,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    tier: "Industrial / Peripheral",
    hasMetro: false,
  },
  {
    slug: "pirallahi",
    nameAz: "Pirallahı",
    aliases: ["pirallahi", "pirallakhi"],
    yeniTikiliSqm: 1250,
    kohneTikiliSqm: 1120,
    heyetEviSqm: 860,
    bagEviSqm: 910,
    ofisKommersiyaSqm: 1100,
    landPerSotAzn: 7200,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 5.0,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    tier: "Island / Peripheral",
    hasMetro: false,
  },
];

export const BAKU_MICRO_DISTRICTS: readonly MicroDistrictDef[] = [
  {
    slug: "iceriseher-bulvar",
    nameAz: "İçərişəhər / Bulvar / Fəvvarələr",
    parentCitySlug: "baki",
    parentDistrictSlug: "sebail",
    aliases: ["iceriseher", "icherisheher", "bulvar", "fevvareler", "azneft", "qiz qalasi"],
    yeniTikiliSqm: 4300,
    kohneTikiliSqm: 3650,
    landPerSotAzn: 220000,
    rentalYieldAnnualPct: 4.8,
    annualTrendPct: 8.8,
    notesAz: "Tarixi mərkəz, Bulvar və Azneft prestij zonası",
  },
  {
    slug: "sahil-torqovi",
    nameAz: "Sahil m. / Nizami küç. (Torqovı)",
    parentCitySlug: "baki",
    parentDistrictSlug: "sebail",
    secondaryDistrictSlugs: ["nesimi"],
    aliases: ["sahil", "sahil metro", "torqovi", "torgovaya", "nizami kucesi", "nizami kuc"],
    yeniTikiliSqm: 4100,
    kohneTikiliSqm: 3500,
    landPerSotAzn: 200000,
    rentalYieldAnnualPct: 4.9,
    annualTrendPct: 8.6,
    notesAz: "Şəhərin mərkəzi piyada və kommersiya zolağı",
  },
  {
    slug: "ag-seher",
    nameAz: "Ağ Şəhər (White City)",
    parentCitySlug: "baki",
    parentDistrictSlug: "xetai",
    aliases: ["ag seher", "agh shahar", "white city", "baku white city"],
    yeniTikiliSqm: 4000,
    kohneTikiliSqm: null,
    landPerSotAzn: 185000,
    rentalYieldAnnualPct: 5.0,
    annualTrendPct: 9.5,
    notesAz: "Müasir premium yaşayış layihəsi; köhnə tikili fondu yoxdur",
  },
  {
    slug: "28-may",
    nameAz: "28 May m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nesimi",
    aliases: ["28 may", "28may", "28 may metro", "port baku"],
    yeniTikiliSqm: 3450,
    kohneTikiliSqm: 3150,
    landPerSotAzn: 155000,
    rentalYieldAnnualPct: 5.2,
    annualTrendPct: 8.3,
    notesAz: "Mərkəzi nəqliyyat qovşağı və işgüzar ərazi",
  },
  {
    slug: "nizami-m",
    nameAz: "Nizami m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nesimi",
    secondaryDistrictSlugs: ["yasamal"],
    aliases: ["nizami metro", "nizami m", "qis parki"],
    yeniTikiliSqm: 3250,
    kohneTikiliSqm: 2950,
    landPerSotAzn: 135000,
    rentalYieldAnnualPct: 5.3,
    annualTrendPct: 8.1,
    notesAz: "Nəsimi və Yasamal sərhədində mərkəzi metro ətrafı",
  },
  {
    slug: "genclik",
    nameAz: "Gənclik m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nerimanov",
    aliases: ["genclik", "ganjlik", "genclik mall", "ataturk parki"],
    yeniTikiliSqm: 3300,
    kohneTikiliSqm: 3000,
    landPerSotAzn: 160000,
    rentalYieldAnnualPct: 5.2,
    annualTrendPct: 8.4,
    notesAz: "Nərimanovun yüksək tələbatlı park və ticarət zonası",
  },
  {
    slug: "neriman-nerimanov",
    nameAz: "Nəriman Nərimanov m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nerimanov",
    aliases: [
      "neriman nerimanov",
      "nariman narimanov",
      "nerimanov metro",
      "narimanov metro",
      "n nerimanov",
      "nerimanov parki",
      "montin",
    ],
    yeniTikiliSqm: 3100,
    kohneTikiliSqm: 2900,
    landPerSotAzn: 135000,
    rentalYieldAnnualPct: 5.3,
    annualTrendPct: 8.0,
    notesAz: "Nərimanov metrosunun ətrafı və Montin qəsəbəsi",
  },
  {
    slug: "elmler-akademiyasi",
    nameAz: "Elmlər Akademiyası m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "yasamal",
    aliases: ["elmler akademiyasi", "elmler", "elmlar", "bdu", "huseyn cavid"],
    yeniTikiliSqm: 3150,
    kohneTikiliSqm: 2850,
    landPerSotAzn: 118000,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 8.0,
    notesAz: "Universitetlər şəhərciyi və mərkəzi Yasamal zonası",
  },
  {
    slug: "xetai-m",
    nameAz: "Xətai m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "xetai",
    aliases: ["xetai metro", "khatai metro", "xetai m", "sevgililer parki"],
    yeniTikiliSqm: 3150,
    kohneTikiliSqm: 2700,
    landPerSotAzn: 120000,
    rentalYieldAnnualPct: 5.3,
    annualTrendPct: 8.5,
    notesAz: "Ağ Şəhər və mərkəzi Xətai metrosu ətrafı",
  },
  {
    slug: "insaatcilar",
    nameAz: "İnşaatçılar m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "yasamal",
    aliases: ["insaatcilar", "inshaatchilar", "serifzade", "yasamal bazari"],
    yeniTikiliSqm: 2680,
    kohneTikiliSqm: 2480,
    landPerSotAzn: 66000,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 7.6,
    notesAz: "Şərifzadə küçəsi və metro ətrafı yaşayış massivi",
  },
  {
    slug: "20-yanvar",
    nameAz: "20 Yanvar m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "yasamal",
    secondaryDistrictSlugs: ["nesimi"],
    aliases: ["20 yanvar", "20yanvar", "samaxinka"],
    yeniTikiliSqm: 2580,
    kohneTikiliSqm: 2420,
    landPerSotAzn: 56000,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 7.4,
    notesAz: "Şamaxinka və Tbilisi prospekti çıxışı",
  },
  {
    slug: "memar-ecemi",
    nameAz: "Memar Əcəmi m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nesimi",
    secondaryDistrictSlugs: ["bineqedi"],
    aliases: ["memar ecemi", "ecemi", "ajami", "3 mkr", "4 mkr", "5 mkr", "3cu mkr", "4cu mkr", "5ci mkr"],
    yeniTikiliSqm: 2520,
    kohneTikiliSqm: 2380,
    landPerSotAzn: 54000,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 7.2,
    notesAz: "3-cü, 4-cü və 5-ci mikrorayonlar zonası",
  },
  {
    slug: "azadliq-7-8-mkr",
    nameAz: "Azadlıq pr. m. / 7–8-ci mkr",
    parentCitySlug: "baki",
    parentDistrictSlug: "bineqedi",
    aliases: ["azadliq", "azadliq pr", "7 mkr", "8 mkr", "7ci mkr", "8ci mkr", "dernegul"],
    yeniTikiliSqm: 2620,
    kohneTikiliSqm: 2450,
    landPerSotAzn: 52000,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 7.3,
    notesAz: "7-ci və 8-ci mikrorayonlar, Azadlıq prospekti metrosu",
  },
  {
    slug: "qara-qarayev",
    nameAz: "Qara Qarayev m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nizami",
    aliases: ["qara qarayev", "qarayev", "gara garayev"],
    yeniTikiliSqm: 2580,
    kohneTikiliSqm: 2440,
    landPerSotAzn: 52000,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 7.5,
    notesAz: "Nizami rayonunun əsas yaşayış və metro zonası",
  },
  {
    slug: "neftciler",
    nameAz: "Neftçilər m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nizami",
    aliases: ["neftciler", "neftchiler", "8ci km", "8 km"],
    yeniTikiliSqm: 2500,
    kohneTikiliSqm: 2380,
    landPerSotAzn: 48000,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 7.4,
    notesAz: "8-ci kilometr qəsəbəsi və Neftçilər metrosu",
  },
  {
    slug: "xalqlar-dostlugu",
    nameAz: "Xalqlar Dostluğu m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nizami",
    secondaryDistrictSlugs: ["xetai"],
    aliases: ["xalqlar dostlugu", "xalqlar", "khalglar"],
    yeniTikiliSqm: 2420,
    kohneTikiliSqm: 2300,
    landPerSotAzn: 44000,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 7.2,
    notesAz: "Nizami və Xətai sərhədində aktiv yaşayış massivi",
  },
  {
    slug: "ehmedli",
    nameAz: "Əhmədli m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "xetai",
    aliases: ["ehmedli", "ahmedli", "ahmadli", "sarayevo"],
    yeniTikiliSqm: 2380,
    kohneTikiliSqm: 2250,
    landPerSotAzn: 42000,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 7.2,
    notesAz: "Xətai rayonunun sıx yaşayış və metro zonası",
  },
  {
    slug: "hezi-aslanov",
    nameAz: "Həzi Aslanov m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "xetai",
    aliases: ["hezi aslanov", "hazi aslanov", "aslanov"],
    yeniTikiliSqm: 2280,
    kohneTikiliSqm: 2150,
    landPerSotAzn: 38000,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 7.0,
    notesAz: "Sonuncu metro stansiyası ətrafı yeni tikililər zonası",
  },
  {
    slug: "koroglu",
    nameAz: "Koroğlu m.",
    parentCitySlug: "baki",
    parentDistrictSlug: "nizami",
    secondaryDistrictSlugs: ["sabuncu"],
    aliases: ["koroglu", "koroghlu"],
    yeniTikiliSqm: 2400,
    kohneTikiliSqm: 2220,
    landPerSotAzn: 42000,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 7.1,
    notesAz: "Heydər Əliyev prospekti və Olimpiya stadionu qovşağı",
  },
  {
    slug: "badamdar",
    nameAz: "Badamdar",
    parentCitySlug: "baki",
    parentDistrictSlug: "sebail",
    aliases: ["badamdar", "patamdart"],
    yeniTikiliSqm: 2480,
    kohneTikiliSqm: 2220,
    landPerSotAzn: 82000,
    rentalYieldAnnualPct: 5.3,
    annualTrendPct: 7.5,
    notesAz: "Səbail rayonunun villa və yeni yaşayış massivi",
  },
  {
    slug: "bayil",
    nameAz: "Bayıl",
    parentCitySlug: "baki",
    parentDistrictSlug: "sebail",
    aliases: ["bayil", "bayil qesebesi", "20ci sahe", "20 sahe"],
    yeniTikiliSqm: 2400,
    kohneTikiliSqm: 2180,
    landPerSotAzn: 65000,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 7.4,
    notesAz: "Dənizkənarı Bayıl yamacı və 20-ci sahə",
  },
  {
    slug: "yeni-yasamal",
    nameAz: "Yeni Yasamal",
    parentCitySlug: "baki",
    parentDistrictSlug: "yasamal",
    aliases: ["yeni yasamal", "new yasamal", "esed ehmedov"],
    yeniTikiliSqm: 2250,
    kohneTikiliSqm: 2100,
    landPerSotAzn: 42000,
    rentalYieldAnnualPct: 5.8,
    annualTrendPct: 7.4,
    notesAz: "Yasamalın əlverişli qiymətli yeni tikili zonası",
  },
  {
    slug: "bakixanov",
    nameAz: "Bakıxanov (Razin)",
    parentCitySlug: "baki",
    parentDistrictSlug: "sabuncu",
    aliases: ["bakixanov", "bakikhanov", "razin", "stansiya razin"],
    yeniTikiliSqm: 2280,
    kohneTikiliSqm: 2120,
    landPerSotAzn: 34000,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 6.9,
    notesAz: "Sabunçu rayonunun mərkəzi qəsəbəsi",
  },
  {
    slug: "yeni-gunesli",
    nameAz: "Yeni Günəşli",
    parentCitySlug: "baki",
    parentDistrictSlug: "suraxani",
    aliases: ["yeni gunesli", "gunesli", "yeni guneshli", "kohne gunesli"],
    yeniTikiliSqm: 2050,
    kohneTikiliSqm: 1920,
    landPerSotAzn: 20000,
    rentalYieldAnnualPct: 5.8,
    annualTrendPct: 6.3,
    notesAz: "Suraxanı rayonunun əsas çoxmərtəbəli yaşayış massivi",
  },
  {
    slug: "bileceri",
    nameAz: "Biləcəri",
    parentCitySlug: "baki",
    parentDistrictSlug: "bineqedi",
    aliases: ["bileceri", "bilajari", "avtovagzal"],
    yeniTikiliSqm: 1920,
    kohneTikiliSqm: 1780,
    landPerSotAzn: 20000,
    rentalYieldAnnualPct: 5.8,
    annualTrendPct: 6.5,
    notesAz: "Avtovağzal metrosu yaxınlığı və Biləcəri qəsəbəsi",
  },
  {
    slug: "masazir",
    nameAz: "Masazır",
    parentCitySlug: "xirdalan-abseron",
    parentDistrictSlug: null,
    alsoShowUnderBakuAlias: true,
    aliases: ["masazir", "qurtulus 93", "qurtulus", "duz golu"],
    yeniTikiliSqm: 1380,
    kohneTikiliSqm: 1200,
    landPerSotAzn: 11500,
    rentalYieldAnnualPct: 6.0,
    annualTrendPct: 7.0,
    notesAz: "Abşeron (Bakı ətrafı) — kütləvi yeni komplekslər zonası",
  },
  {
    slug: "merdekan",
    nameAz: "Mərdəkan",
    parentCitySlug: "baki",
    parentDistrictSlug: "xezer",
    aliases: ["merdekan", "mardakan"],
    yeniTikiliSqm: 1950,
    kohneTikiliSqm: 1650,
    landPerSotAzn: 36000,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 7.5,
    notesAz: "Xəzər rayonunun prestij bağ evi və villa zonası",
  },
  {
    slug: "suvelan",
    nameAz: "Şüvəlan",
    parentCitySlug: "baki",
    parentDistrictSlug: "xezer",
    aliases: ["suvelan", "shuvelan", "suvalan"],
    yeniTikiliSqm: 1850,
    kohneTikiliSqm: 1580,
    landPerSotAzn: 31000,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 7.3,
    notesAz: "Sahil və bağ evləri ilə seçilən qəsəbə",
  },
  {
    slug: "bilgeh",
    nameAz: "Bilgəh",
    parentCitySlug: "baki",
    parentDistrictSlug: "xezer",
    aliases: ["bilgeh", "bilgah"],
    yeniTikiliSqm: 2050,
    kohneTikiliSqm: 1680,
    landPerSotAzn: 35000,
    rentalYieldAnnualPct: 5.3,
    annualTrendPct: 7.6,
    notesAz: "Dənizkənarı premium bağ və kurort zolağı",
  },
  {
    slug: "nardaran",
    nameAz: "Nardaran (Sea Breeze ətrafı)",
    parentCitySlug: "baki",
    parentDistrictSlug: "sabuncu",
    aliases: ["nardaran", "sea breeze", "seabreeze", "lehis baglari"],
    yeniTikiliSqm: 2550,
    kohneTikiliSqm: 1550,
    landPerSotAzn: 28000,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 8.8,
    notesAz: "Sea Breeze kurort kompleksi və Ləhiş bağları zonası",
  },
  {
    slug: "zabrat-mastaga",
    nameAz: "Zabrat / Maştağa",
    parentCitySlug: "baki",
    parentDistrictSlug: "sabuncu",
    aliases: ["zabrat", "mastaga", "mashtaga", "zabrat 1", "zabrat 2"],
    yeniTikiliSqm: 1450,
    kohneTikiliSqm: 1300,
    landPerSotAzn: 11500,
    rentalYieldAnnualPct: 5.8,
    annualTrendPct: 6.0,
    notesAz: "Sabunçu rayonunun həyət evi üstünlüklü qəsəbələri",
  },
  {
    slug: "lokbatan",
    nameAz: "Lökbatan",
    parentCitySlug: "baki",
    parentDistrictSlug: "qaradag",
    aliases: ["lokbatan", "loekbatan", "sahil qesebesi"],
    yeniTikiliSqm: 1500,
    kohneTikiliSqm: 1320,
    landPerSotAzn: 9500,
    rentalYieldAnnualPct: 5.8,
    annualTrendPct: 5.6,
    notesAz: "Qaradağ rayonunun inzibati və yaşayış mərkəzi",
  },
];

export const REGION_CITIES: readonly RegionCityDef[] = [
  {
    slug: "sumqayit",
    nameAz: "Sumqayıt",
    aliases: ["sumqayit", "sumgait", "sumqayit seheri"],
    yeniTikiliSqm: 1650,
    kohneTikiliSqm: 1550,
    heyetEviSqm: 960,
    bagEviSqm: 1010,
    ofisKommersiyaSqm: 1700,
    landPerSotAzn: 13500,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 6.8,
    minSpreadPct: 8,
    maxSpreadPct: 14,
    marketDriverAz: "Bakı metropoliten dəhlizi və sənaye mərkəzi",
  },
  {
    slug: "xirdalan-abseron",
    nameAz: "Xırdalan / Abşeron",
    aliases: ["xirdalan", "khirdalan", "abseron", "absheron", "saray", "mehemmedli"],
    yeniTikiliSqm: 1480,
    kohneTikiliSqm: 1320,
    heyetEviSqm: 920,
    bagEviSqm: 970,
    ofisKommersiyaSqm: 1600,
    landPerSotAzn: 14500,
    rentalYieldAnnualPct: 5.9,
    annualTrendPct: 7.0,
    minSpreadPct: 8,
    maxSpreadPct: 14,
    marketDriverAz: "Bakı ətrafı aktiv yaşayış və ipoteka bazarı",
  },
  {
    slug: "gence",
    nameAz: "Gəncə",
    aliases: ["gence", "ganja", "ganca"],
    yeniTikiliSqm: 1180,
    kohneTikiliSqm: 920,
    heyetEviSqm: 780,
    bagEviSqm: 820,
    ofisKommersiyaSqm: 1250,
    landPerSotAzn: 8200,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 5.8,
    minSpreadPct: 9,
    maxSpreadPct: 15,
    marketDriverAz: "Ölkənin ikinci böyük şəhər və təhsil mərkəzi",
  },
  {
    slug: "qebele",
    nameAz: "Qəbələ",
    aliases: ["qebele", "gabala", "qabala"],
    yeniTikiliSqm: 1450,
    kohneTikiliSqm: 960,
    heyetEviSqm: 1150,
    bagEviSqm: 1200,
    ofisKommersiyaSqm: 1350,
    landPerSotAzn: 9200,
    rentalYieldAnnualPct: 5.9,
    annualTrendPct: 7.5,
    minSpreadPct: 9,
    maxSpreadPct: 16,
    marketDriverAz: "Turizm, kurort və kottec investisiya tələbi",
  },
  {
    slug: "samaxi",
    nameAz: "Şamaxı",
    aliases: ["samaxi", "shamakhi", "samakhi"],
    yeniTikiliSqm: 1300,
    kohneTikiliSqm: 900,
    heyetEviSqm: 980,
    bagEviSqm: 1030,
    ofisKommersiyaSqm: 1150,
    landPerSotAzn: 6500,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 6.5,
    minSpreadPct: 9,
    maxSpreadPct: 16,
    marketDriverAz: "Bakıya yaxın dağ kurort və istirahət bazarı",
  },
  {
    slug: "mingecevir",
    nameAz: "Mingəçevir",
    aliases: ["mingecevir", "mingachevir"],
    yeniTikiliSqm: 1200,
    kohneTikiliSqm: 900,
    heyetEviSqm: 800,
    bagEviSqm: 840,
    ofisKommersiyaSqm: 1150,
    landPerSotAzn: 6000,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 5.2,
    minSpreadPct: 9,
    maxSpreadPct: 15,
    marketDriverAz: "Kür sahili energetika və regional xidmət mərkəzi",
  },
  {
    slug: "seki",
    nameAz: "Şəki",
    aliases: ["seki", "sheki"],
    yeniTikiliSqm: 1150,
    kohneTikiliSqm: 850,
    heyetEviSqm: 840,
    bagEviSqm: 880,
    ofisKommersiyaSqm: 1100,
    landPerSotAzn: 5600,
    rentalYieldAnnualPct: 5.6,
    annualTrendPct: 5.5,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Tarixi turizm və qonaqpərvərlik bazarı",
  },
  {
    slug: "quba",
    nameAz: "Quba",
    aliases: ["quba", "guba"],
    yeniTikiliSqm: 1180,
    kohneTikiliSqm: 830,
    heyetEviSqm: 880,
    bagEviSqm: 930,
    ofisKommersiyaSqm: 1100,
    landPerSotAzn: 6500,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 6.2,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Şimal turizm və bağ evi tələbi",
  },
  {
    slug: "lenkeran",
    nameAz: "Lənkəran",
    aliases: ["lenkeran", "lankaran"],
    yeniTikiliSqm: 1120,
    kohneTikiliSqm: 820,
    heyetEviSqm: 810,
    bagEviSqm: 850,
    ofisKommersiyaSqm: 1100,
    landPerSotAzn: 6000,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 5.5,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Cənub regionu ticarət və sahil turizm mərkəzi",
  },
  {
    slug: "naxcivan",
    nameAz: "Naxçıvan",
    aliases: ["naxcivan", "nakhchivan"],
    yeniTikiliSqm: 1150,
    kohneTikiliSqm: 860,
    heyetEviSqm: 820,
    bagEviSqm: 860,
    ofisKommersiyaSqm: 1180,
    landPerSotAzn: 7000,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 5.5,
    minSpreadPct: 9,
    maxSpreadPct: 15,
    marketDriverAz: "Muxtar Respublika inzibati və yaşayış mərkəzi",
  },
  {
    slug: "ismayilli",
    nameAz: "İsmayıllı",
    aliases: ["ismayilli", "ismayili"],
    yeniTikiliSqm: 1080,
    kohneTikiliSqm: 800,
    heyetEviSqm: 880,
    bagEviSqm: 920,
    ofisKommersiyaSqm: 1000,
    landPerSotAzn: 5600,
    rentalYieldAnnualPct: 5.7,
    annualTrendPct: 6.0,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Ekoturizm, İvanovka və bağ evi bazarı",
  },
  {
    slug: "xacmaz",
    nameAz: "Xaçmaz",
    aliases: ["xacmaz", "khachmaz", "nabran"],
    yeniTikiliSqm: 960,
    kohneTikiliSqm: 740,
    heyetEviSqm: 760,
    bagEviSqm: 800,
    ofisKommersiyaSqm: 960,
    landPerSotAzn: 5200,
    rentalYieldAnnualPct: 5.5,
    annualTrendPct: 5.0,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Şimal ticarət və Nabran yay kurort zonası",
  },
  {
    slug: "sirvan",
    nameAz: "Şirvan",
    aliases: ["sirvan", "shirvan"],
    yeniTikiliSqm: 920,
    kohneTikiliSqm: 720,
    heyetEviSqm: 700,
    bagEviSqm: 740,
    ofisKommersiyaSqm: 900,
    landPerSotAzn: 4200,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 4.5,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Sənaye və regional logistika şəhəri",
  },
  {
    slug: "yevlax",
    nameAz: "Yevlax",
    aliases: ["yevlax", "yevlakh"],
    yeniTikiliSqm: 880,
    kohneTikiliSqm: 700,
    heyetEviSqm: 670,
    bagEviSqm: 700,
    ofisKommersiyaSqm: 900,
    landPerSotAzn: 4000,
    rentalYieldAnnualPct: 5.4,
    annualTrendPct: 4.5,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Mərkəzi nəqliyyat və ticarət qovşağı",
  },
  {
    slug: "berde",
    nameAz: "Bərdə",
    aliases: ["berde", "barda"],
    yeniTikiliSqm: 830,
    kohneTikiliSqm: 660,
    heyetEviSqm: 640,
    bagEviSqm: 670,
    ofisKommersiyaSqm: 860,
    landPerSotAzn: 3600,
    rentalYieldAnnualPct: 5.3,
    annualTrendPct: 4.5,
    minSpreadPct: 10,
    maxSpreadPct: 16,
    marketDriverAz: "Qarabağ iqtisadi zonasının ticarət mərkəzi",
  },
];

export const NEIGHBORING_DISTRICTS: Readonly<Record<BakuDistrictSlug, readonly BakuDistrictSlug[]>> = {
  sebail: ["nesimi", "yasamal", "qaradag"],
  nerimanov: ["nesimi", "nizami", "xetai", "bineqedi", "sabuncu"],
  nesimi: ["sebail", "yasamal", "nerimanov", "bineqedi"],
  yasamal: ["sebail", "nesimi", "bineqedi", "qaradag"],
  xetai: ["nerimanov", "nizami", "suraxani", "sabuncu"],
  nizami: ["nerimanov", "xetai", "sabuncu", "suraxani"],
  bineqedi: ["nesimi", "nerimanov", "yasamal", "sabuncu"],
  sabuncu: ["nerimanov", "nizami", "xetai", "bineqedi", "suraxani", "xezer"],
  suraxani: ["xetai", "nizami", "sabuncu", "xezer"],
  xezer: ["sabuncu", "suraxani", "pirallahi"],
  qaradag: ["sebail", "yasamal"],
  pirallahi: ["xezer"],
};

export function normalizeAzText(raw: string): string {
  return raw
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ə/g, "e")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ğ/g, "g")
    .replace(/ş/g, "s")
    .replace(/ç/g, "c")
    .replace(/(?<!\d)(\d+)(?:\s*[-–—]\s*|\s*)(?:ci|cu)\b/g, "$1")
    .replace(/[/().,:;'"’!?–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function applyPhoneticDigraphs(norm: string): string {
  return norm
    .replace(/sh/g, "s")
    .replace(/ch/g, "c")
    .replace(/kh/g, "x")
    .replace(/gh/g, "g")
    .replace(/ph/g, "f");
}

const QUALIFIER_CANONICAL_MAP: Readonly<Record<string, string>> = {
  metrosu: "metro",
  metro: "metro",
  mst: "metro",
  m: "metro",
  kucesi: "kucesi",
  kuc: "kucesi",
  prospekti: "prospekti",
  pr: "prospekti",
  rayonu: "rayonu",
  rayon: "rayonu",
  r: "rayonu",
  qesebesi: "qesebesi",
  qes: "qesebesi",
  seheri: "seheri",
  seh: "seheri",
  mikrorayonu: "mkr",
  mikrorayon: "mkr",
  mkr: "mkr",
  kilometr: "km",
  km: "km",
};

/**
 * Phonetic + qualifier-canonicalizing key that PRESERVES administrative/street/metro
 * qualifiers ("metro", "kucesi", "rayonu", "qesebesi", "prospekti") so district names
 * such as "Nərimanov" / "Nizami" / "Xətai" never collapse onto metro or street aliases.
 */
export function toLocationSearchKey(raw: string): string {
  const phonetic = applyPhoneticDigraphs(normalizeAzText(raw))
    .replace(/\bm st\b/g, "metro")
    .replace(/\br nu\b/g, "rayonu")
    .replace(/\br n\b/g, "rayonu");

  return phonetic
    .split(" ")
    .filter((token) => token.length > 0)
    .map((token) => QUALIFIER_CANONICAL_MAP[token] ?? token)
    .join(" ")
    .trim();
}

export function toPhoneticAzKey(raw: string): string {
  const norm = applyPhoneticDigraphs(normalizeAzText(raw))
    .replace(/\bm st\b/g, " ")
    .replace(/\br nu\b/g, " ")
    .replace(/\br n\b/g, " ");

  const fillerWords = new Set([
    "rayonu",
    "rayon",
    "r",
    "seheri",
    "seh",
    "qesebesi",
    "qes",
    "metrosu",
    "metro",
    "mst",
    "m",
    "mikrorayon",
    "mikrorayonu",
    "kuc",
    "kucesi",
    "pr",
    "prospekti",
  ]);

  return norm
    .split(" ")
    .filter((token) => token.length > 0 && !fillerWords.has(token))
    .join(" ")
    .trim();
}

export interface CityOrRegionOption {
  slug: "baki" | RegionSlug;
  nameAz: string;
}

export function getCityOrRegionOptions(): CityOrRegionOption[] {
  return [
    { slug: "baki", nameAz: "Bakı" },
    ...REGION_CITIES.map((r) => ({ slug: r.slug, nameAz: r.nameAz })),
  ];
}

export function getDistrictOptions(cityOrRegion: string): BakuDistrictDef[] {
  const key = toPhoneticAzKey(cityOrRegion);
  if (key === "baki" || key === "baku" || key === "baki seheri") {
    return [...BAKU_DISTRICTS];
  }
  return [];
}

export function getMicroDistrictOptions(
  cityOrRegion: string,
  district?: string | null,
): MicroDistrictDef[] {
  const cityKey = toPhoneticAzKey(cityOrRegion);
  const isBaku = cityKey === "baki" || cityKey === "baku";
  const isAbseron = cityKey === "xirdalan abseron" || cityKey === "xirdalan" || cityKey === "abseron";

  if (!isBaku && !isAbseron) {
    return [];
  }

  if (isAbseron) {
    return BAKU_MICRO_DISTRICTS.filter((m) => m.parentCitySlug === "xirdalan-abseron");
  }

  if (!district) {
    return BAKU_MICRO_DISTRICTS.filter(
      (m) => m.parentCitySlug === "baki" || m.alsoShowUnderBakuAlias === true,
    );
  }

  const distKey = toPhoneticAzKey(district);
  if (distKey === "abseron etrafi" || distKey === "abseron") {
    return BAKU_MICRO_DISTRICTS.filter((m) => m.alsoShowUnderBakuAlias === true);
  }

  const foundDistrict = findBakuDistrict(district);
  if (!foundDistrict) {
    return [];
  }

  return BAKU_MICRO_DISTRICTS.filter(
    (m) =>
      m.parentDistrictSlug === foundDistrict.slug ||
      (m.secondaryDistrictSlugs?.includes(foundDistrict.slug) ?? false),
  );
}

export function findBakuDistrict(query: string): BakuDistrictDef | undefined {
  const norm = normalizeAzText(query);
  const phonetic = toPhoneticAzKey(query);
  return BAKU_DISTRICTS.find(
    (d) =>
      d.slug === query ||
      normalizeAzText(d.nameAz) === norm ||
      toPhoneticAzKey(d.nameAz) === phonetic ||
      d.aliases.some((a) => normalizeAzText(a) === norm || toPhoneticAzKey(a) === phonetic),
  );
}

export function findMicroDistrict(query: string): MicroDistrictDef | undefined {
  const norm = normalizeAzText(query);
  const searchKey = toLocationSearchKey(query);
  return BAKU_MICRO_DISTRICTS.find(
    (m) =>
      m.slug === query ||
      normalizeAzText(m.nameAz) === norm ||
      toLocationSearchKey(m.nameAz) === searchKey ||
      m.aliases.some(
        (a) => normalizeAzText(a) === norm || toLocationSearchKey(a) === searchKey,
      ),
  );
}

export function findRegionCity(query: string): RegionCityDef | undefined {
  const norm = normalizeAzText(query);
  const phonetic = toPhoneticAzKey(query);
  return REGION_CITIES.find(
    (r) =>
      r.slug === query ||
      normalizeAzText(r.nameAz) === norm ||
      toPhoneticAzKey(r.nameAz) === phonetic ||
      r.aliases.some((a) => normalizeAzText(a) === norm || toPhoneticAzKey(a) === phonetic),
  );
}

export interface ResolvedLocationText {
  citySlug: "baki" | RegionSlug | null;
  cityNameAz: string | null;
  districtSlug: BakuDistrictSlug | null;
  districtNameAz: string | null;
  microDistrictSlug: string | null;
  microDistrictNameAz: string | null;
  matchedBy: "micro_district" | "district" | "region" | null;
  confidence: number;
}

function containsTokenPhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const paddedHaystack = ` ${haystack} `;
  const paddedNeedle = ` ${needle} `;
  return paddedHaystack.includes(paddedNeedle);
}

export function resolveLocationFromText(rawText: string): ResolvedLocationText {
  const norm = normalizeAzText(rawText);
  const searchKey = toLocationSearchKey(rawText);
  const phonetic = toPhoneticAzKey(rawText);

  if (!norm && !searchKey && !phonetic) {
    return {
      citySlug: null,
      cityNameAz: null,
      districtSlug: null,
      districtNameAz: null,
      microDistrictSlug: null,
      microDistrictNameAz: null,
      matchedBy: null,
      confidence: 0,
    };
  }

  // 1. Micro-districts first (longest alias priority so "yeni yasamal" matches before "yasamal").
  //    Uses qualifier-preserving `searchKey` so metro/street qualifiers are NEVER stripped
  //    (preventing "Nərimanov"/"Nizami"/"Xətai" from colliding with metro/street aliases).
  const microCandidates: Array<{ micro: MicroDistrictDef; score: number }> = [];
  for (const micro of BAKU_MICRO_DISTRICTS) {
    const candidateStrings = [micro.nameAz, ...micro.aliases];
    let bestLen = 0;
    for (const c of candidateStrings) {
      const cNorm = normalizeAzText(c);
      const cKey = toLocationSearchKey(c);
      if (cNorm && containsTokenPhrase(norm, cNorm)) {
        bestLen = Math.max(bestLen, cNorm.length);
      }
      if (cKey && containsTokenPhrase(searchKey, cKey)) {
        bestLen = Math.max(bestLen, cKey.length + 1);
      }
    }
    if (bestLen > 0) {
      microCandidates.push({ micro, score: bestLen });
    }
  }

  if (microCandidates.length > 0) {
    microCandidates.sort((a, b) => b.score - a.score);
    const best = microCandidates[0].micro;
    const parentDistrict = best.parentDistrictSlug
      ? BAKU_DISTRICTS.find((d) => d.slug === best.parentDistrictSlug) ?? null
      : null;
    const parentCityName =
      best.parentCitySlug === "baki"
        ? "Bakı"
        : REGION_CITIES.find((r) => r.slug === best.parentCitySlug)?.nameAz ?? "Xırdalan / Abşeron";

    return {
      citySlug: best.parentCitySlug,
      cityNameAz: parentCityName,
      districtSlug: parentDistrict?.slug ?? null,
      districtNameAz: parentDistrict?.nameAz ?? null,
      microDistrictSlug: best.slug,
      microDistrictNameAz: best.nameAz,
      matchedBy: "micro_district",
      confidence: 0.92,
    };
  }

  // 2. Baku districts
  const districtCandidates: Array<{ district: BakuDistrictDef; score: number }> = [];
  for (const district of BAKU_DISTRICTS) {
    const candidateStrings = [district.nameAz, ...district.aliases];
    let bestLen = 0;
    for (const c of candidateStrings) {
      const cNorm = normalizeAzText(c);
      const cKey = toLocationSearchKey(c);
      const cPhon = toPhoneticAzKey(c);
      if (cNorm && containsTokenPhrase(norm, cNorm)) {
        bestLen = Math.max(bestLen, cNorm.length);
      }
      if (cKey && containsTokenPhrase(searchKey, cKey)) {
        bestLen = Math.max(bestLen, cKey.length + 1);
      }
      if (cPhon && (containsTokenPhrase(phonetic, cPhon) || containsTokenPhrase(norm, cPhon))) {
        bestLen = Math.max(bestLen, cPhon.length + 1);
      }
    }
    if (bestLen > 0) {
      districtCandidates.push({ district, score: bestLen });
    }
  }

  if (districtCandidates.length > 0) {
    districtCandidates.sort((a, b) => b.score - a.score);
    const best = districtCandidates[0].district;
    return {
      citySlug: "baki",
      cityNameAz: "Bakı",
      districtSlug: best.slug,
      districtNameAz: best.nameAz,
      microDistrictSlug: null,
      microDistrictNameAz: null,
      matchedBy: "district",
      confidence: 0.85,
    };
  }

  // 3. Regional cities
  const regionCandidates: Array<{ region: RegionCityDef; score: number }> = [];
  for (const region of REGION_CITIES) {
    const candidateStrings = [region.nameAz, ...region.aliases];
    let bestLen = 0;
    for (const c of candidateStrings) {
      const cNorm = normalizeAzText(c);
      const cKey = toLocationSearchKey(c);
      const cPhon = toPhoneticAzKey(c);
      if (cNorm && containsTokenPhrase(norm, cNorm)) {
        bestLen = Math.max(bestLen, cNorm.length);
      }
      if (cKey && containsTokenPhrase(searchKey, cKey)) {
        bestLen = Math.max(bestLen, cKey.length + 1);
      }
      if (cPhon && (containsTokenPhrase(phonetic, cPhon) || containsTokenPhrase(norm, cPhon))) {
        bestLen = Math.max(bestLen, cPhon.length + 1);
      }
    }
    if (bestLen > 0) {
      regionCandidates.push({ region, score: bestLen });
    }
  }

  if (regionCandidates.length > 0) {
    regionCandidates.sort((a, b) => b.score - a.score);
    const best = regionCandidates[0].region;
    return {
      citySlug: best.slug,
      cityNameAz: best.nameAz,
      districtSlug: null,
      districtNameAz: null,
      microDistrictSlug: null,
      microDistrictNameAz: null,
      matchedBy: "region",
      confidence: 0.82,
    };
  }

  // 4. Generic Baku mention fallback
  if (containsTokenPhrase(phonetic, "baki") || containsTokenPhrase(phonetic, "baku")) {
    return {
      citySlug: "baki",
      cityNameAz: "Bakı",
      districtSlug: null,
      districtNameAz: null,
      microDistrictSlug: null,
      microDistrictNameAz: null,
      matchedBy: "region",
      confidence: 0.6,
    };
  }

  return {
    citySlug: null,
    cityNameAz: null,
    districtSlug: null,
    districtNameAz: null,
    microDistrictSlug: null,
    microDistrictNameAz: null,
    matchedBy: null,
    confidence: 0,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundTo10(val: number): number {
  return Math.round(val / 10) * 10;
}

export function deriveMicroDistrictRate(
  micro: MicroDistrictDef,
  propertyType: PropertyType,
): number | null {
  if (propertyType === "yeni_tikili") {
    return micro.yeniTikiliSqm;
  }
  if (propertyType === "kohne_tikili") {
    return micro.kohneTikiliSqm;
  }

  const parent =
    micro.parentDistrictSlug
      ? BAKU_DISTRICTS.find((d) => d.slug === micro.parentDistrictSlug)
      : REGION_CITIES.find((r) => r.slug === micro.parentCitySlug);

  if (!parent) {
    return null;
  }

  const zoneRatio = clamp(micro.yeniTikiliSqm / parent.yeniTikiliSqm, 0.7, 1.5);
  const derivedHeyet = roundTo10(parent.heyetEviSqm * zoneRatio);

  if (propertyType === "heyet_evi") {
    return derivedHeyet;
  }
  if (propertyType === "bag_evi") {
    return roundTo10(derivedHeyet * 1.05);
  }
  return roundTo10(parent.ofisKommersiyaSqm * zoneRatio);
}

export interface BaselineResolution {
  citySlug: "baki" | RegionSlug;
  cityNameAz: string;
  districtSlug: BakuDistrictSlug | null;
  districtNameAz: string | null;
  microDistrictSlug: string | null;
  microDistrictNameAz: string | null;
  basePricePerSqmAzn: number;
  landPricePerSotAzn: number;
  rentalYieldAnnualPct: number;
  annualTrendPct: number;
  minSpreadPct: number;
  maxSpreadPct: number;
  resolvedLevel: "micro_district" | "district" | "region";
  resolvedLabelAz: string;
  warningAz?: string;
}

function pickPropertyRate(
  source: {
    yeniTikiliSqm: number;
    kohneTikiliSqm: number;
    heyetEviSqm: number;
    bagEviSqm: number;
    ofisKommersiyaSqm: number;
  },
  propertyType: PropertyType,
): number {
  switch (propertyType) {
    case "yeni_tikili":
      return source.yeniTikiliSqm;
    case "kohne_tikili":
      return source.kohneTikiliSqm;
    case "heyet_evi":
      return source.heyetEviSqm;
    case "bag_evi":
      return source.bagEviSqm;
    case "ofis_kommersiya":
      return source.ofisKommersiyaSqm;
  }
}

export function resolveBaselineFromGeography(params: {
  cityOrRegion: string;
  district?: string | null;
  microDistrict?: string | null;
  propertyType: PropertyType;
}): BaselineResolution {
  const { cityOrRegion, district, microDistrict, propertyType } = params;

  const micro = microDistrict ? findMicroDistrict(microDistrict) : undefined;
  if (microDistrict && !micro) {
    throw new Error("Seçilmiş şəhər və ya rayon bazada tapılmadı");
  }

  const cityKey = toPhoneticAzKey(cityOrRegion);
  const isBakuInput = cityKey === "baki" || cityKey === "baku" || cityKey === "baki seheri";

  if (micro) {
    const parentDistrict = micro.parentDistrictSlug
      ? BAKU_DISTRICTS.find((d) => d.slug === micro.parentDistrictSlug) ?? null
      : null;
    const parentRegion =
      micro.parentCitySlug !== "baki"
        ? REGION_CITIES.find((r) => r.slug === micro.parentCitySlug) ?? null
        : null;

    const derived = deriveMicroDistrictRate(micro, propertyType);
    if (derived !== null) {
      return {
        citySlug: micro.parentCitySlug,
        cityNameAz: micro.parentCitySlug === "baki" ? "Bakı" : parentRegion?.nameAz ?? "Xırdalan / Abşeron",
        districtSlug: parentDistrict?.slug ?? null,
        districtNameAz: parentDistrict?.nameAz ?? null,
        microDistrictSlug: micro.slug,
        microDistrictNameAz: micro.nameAz,
        basePricePerSqmAzn: derived,
        landPricePerSotAzn: micro.landPerSotAzn,
        rentalYieldAnnualPct: micro.rentalYieldAnnualPct,
        annualTrendPct: micro.annualTrendPct,
        minSpreadPct: parentDistrict?.minSpreadPct ?? parentRegion?.minSpreadPct ?? 7,
        maxSpreadPct: parentDistrict?.maxSpreadPct ?? parentRegion?.maxSpreadPct ?? 12,
        resolvedLevel: "micro_district",
        resolvedLabelAz: parentDistrict
          ? `${parentDistrict.nameAz} r., ${micro.nameAz}`
          : micro.nameAz,
      };
    }

    // e.g. Ağ Şəhər + kohne_tikili fallback to parent Xətai district
    if (parentDistrict) {
      return {
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: parentDistrict.slug,
        districtNameAz: parentDistrict.nameAz,
        microDistrictSlug: micro.slug,
        microDistrictNameAz: micro.nameAz,
        basePricePerSqmAzn: pickPropertyRate(parentDistrict, propertyType),
        landPricePerSotAzn: micro.landPerSotAzn,
        rentalYieldAnnualPct: micro.rentalYieldAnnualPct,
        annualTrendPct: micro.annualTrendPct,
        minSpreadPct: parentDistrict.minSpreadPct,
        maxSpreadPct: parentDistrict.maxSpreadPct,
        resolvedLevel: "district",
        resolvedLabelAz: `${parentDistrict.nameAz} r., ${micro.nameAz}`,
        warningAz: `${micro.nameAz} zonasında köhnə tikili fondu məhdud olduğu üçün ${parentDistrict.nameAz} rayonu üzrə baza qiyməti tətbiq edildi`,
      };
    }
  }

  if (isBakuInput) {
    if (district) {
      const dist = findBakuDistrict(district);
      if (!dist) {
        throw new Error("Seçilmiş şəhər və ya rayon bazada tapılmadı");
      }
      return {
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: dist.slug,
        districtNameAz: dist.nameAz,
        microDistrictSlug: null,
        microDistrictNameAz: null,
        basePricePerSqmAzn: pickPropertyRate(dist, propertyType),
        landPricePerSotAzn: dist.landPerSotAzn,
        rentalYieldAnnualPct: dist.rentalYieldAnnualPct,
        annualTrendPct: dist.annualTrendPct,
        minSpreadPct: dist.minSpreadPct,
        maxSpreadPct: dist.maxSpreadPct,
        resolvedLevel: "district",
        resolvedLabelAz: `Bakı, ${dist.nameAz} rayonu`,
      };
    }

    // Whole Baku average (if district not provided)
    const rates = BAKU_DISTRICTS.map((d) => pickPropertyRate(d, propertyType));
    const avgRate = roundTo10(rates.reduce((a, b) => a + b, 0) / rates.length);
    const avgLand = roundTo10(
      BAKU_DISTRICTS.reduce((a, b) => a + b.landPerSotAzn, 0) / BAKU_DISTRICTS.length,
    );
    return {
      citySlug: "baki",
      cityNameAz: "Bakı",
      districtSlug: null,
      districtNameAz: null,
      microDistrictSlug: null,
      microDistrictNameAz: null,
      basePricePerSqmAzn: avgRate,
      landPricePerSotAzn: avgLand,
      rentalYieldAnnualPct: 5.8,
      annualTrendPct: 7.4,
      minSpreadPct: 9,
      maxSpreadPct: 15,
      resolvedLevel: "region",
      resolvedLabelAz: "Bakı şəhəri (ümumi ortalama)",
    };
  }

  const region = findRegionCity(cityOrRegion);
  if (!region) {
    throw new Error("Seçilmiş şəhər və ya rayon bazada tapılmadı");
  }

  return {
    citySlug: region.slug,
    cityNameAz: region.nameAz,
    districtSlug: null,
    districtNameAz: null,
    microDistrictSlug: null,
    microDistrictNameAz: null,
    basePricePerSqmAzn: pickPropertyRate(region, propertyType),
    landPricePerSotAzn: region.landPerSotAzn,
    rentalYieldAnnualPct: region.rentalYieldAnnualPct,
    annualTrendPct: region.annualTrendPct,
    minSpreadPct: region.minSpreadPct,
    maxSpreadPct: region.maxSpreadPct,
    resolvedLevel: "region",
    resolvedLabelAz: region.nameAz,
  };
}

export class ValuationValidationError extends Error {
  readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = "ValuationValidationError";
    this.field = field;
  }
}

export function normalizeLocationPlaceholder(raw: string | null | undefined): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const norm = normalizeAzText(trimmed);
  if (
    norm === "diger" ||
    norm === "other" ||
    norm === "diger qeyd olunmayib" ||
    norm === "qeyd olunmayib"
  ) {
    return undefined;
  }
  return trimmed;
}

export function validateAndNormalizeLocation(params: {
  cityOrRegion: string;
  district?: string | null;
  microDistrict?: string | null;
}): {
  cityOrRegion: string;
  district: string | undefined;
  microDistrict: string | undefined;
} {
  const cityOrRegion = params.cityOrRegion.trim();
  const district = normalizeLocationPlaceholder(params.district);
  const microDistrict = normalizeLocationPlaceholder(params.microDistrict);

  const cityKey = toPhoneticAzKey(cityOrRegion);
  const isBakuInput =
    cityKey === "baki" || cityKey === "baku" || cityKey === "baki seheri";

  if (isBakuInput) {
    let resolvedDist: BakuDistrictDef | undefined;
    let isAbseronAliasDistrict = false;
    if (district) {
      const distKey = toPhoneticAzKey(district);
      if (distKey === "abseron etrafi" || distKey === "abseron") {
        isAbseronAliasDistrict = true;
      } else {
        resolvedDist = findBakuDistrict(district);
        if (!resolvedDist) {
          throw new ValuationValidationError(
            "Seçilmiş Bakı rayonu bazada tapılmadı",
            "district",
          );
        }
      }
    }

    let resolvedMicro: MicroDistrictDef | undefined;
    if (microDistrict) {
      resolvedMicro = findMicroDistrict(microDistrict);
      if (!resolvedMicro) {
        throw new ValuationValidationError(
          "Seçilmiş qəsəbə və ya mikrorayon bazada tapılmadı",
          "microDistrict",
        );
      }
    }

    if (isAbseronAliasDistrict && resolvedMicro) {
      if (resolvedMicro.alsoShowUnderBakuAlias !== true) {
        throw new ValuationValidationError(
          "Seçilmiş qəsəbə/mikrorayon seçilmiş rayona aid deyil",
          "microDistrict",
        );
      }
    } else if (resolvedDist && resolvedMicro) {
      const belongsToDistrict =
        resolvedMicro.parentDistrictSlug === resolvedDist.slug ||
        (resolvedMicro.secondaryDistrictSlugs?.includes(resolvedDist.slug) ?? false);
      if (!belongsToDistrict) {
        throw new ValuationValidationError(
          "Seçilmiş qəsəbə/mikrorayon seçilmiş rayona aid deyil",
          "microDistrict",
        );
      }
    } else if (!resolvedDist && resolvedMicro) {
      const allowedUnderBaku =
        resolvedMicro.parentCitySlug === "baki" ||
        resolvedMicro.alsoShowUnderBakuAlias === true;
      if (!allowedUnderBaku) {
        throw new ValuationValidationError(
          "Seçilmiş qəsəbə/mikrorayon Bakı şəhərinə aid deyil",
          "microDistrict",
        );
      }
    }

    return {
      cityOrRegion: "baki",
      district: resolvedDist?.slug,
      microDistrict: resolvedMicro?.slug,
    };
  }

  const region = findRegionCity(cityOrRegion);
  if (!region) {
    throw new ValuationValidationError(
      "Seçilmiş şəhər və ya rayon bazada tapılmadı",
      "cityOrRegion",
    );
  }

  if (district) {
    const distKey = toPhoneticAzKey(district);
    if (distKey !== toPhoneticAzKey(region.nameAz) && district !== region.slug) {
      throw new ValuationValidationError(
        "Bu region üzrə Bakı rayonu seçilə bilməz",
        "district",
      );
    }
  }

  let resolvedMicro: MicroDistrictDef | undefined;
  if (microDistrict) {
    resolvedMicro = findMicroDistrict(microDistrict);
    if (!resolvedMicro || resolvedMicro.parentCitySlug !== region.slug) {
      throw new ValuationValidationError(
        "Seçilmiş qəsəbə/mikrorayon bu regiona aid deyil",
        "microDistrict",
      );
    }
  }

  return {
    cityOrRegion: region.slug,
    district: undefined,
    microDistrict: resolvedMicro?.slug,
  };
}
