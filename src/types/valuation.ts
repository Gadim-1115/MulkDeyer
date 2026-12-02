import type {
  DocumentType,
  PixelMetrics,
  PlanTier,
  PropertyType,
  RepairLevel,
  UserRole,
  ValuationMode,
} from "@/lib/db/types";

export type {
  DocumentType,
  PixelMetrics,
  PlanTier,
  PropertyType,
  RepairLevel,
  UserRole,
  ValuationMode,
};

export type BuildingProjectType =
  | "stalinka"
  | "minsk"
  | "leninqrad"
  | "kiyev"
  | "eksperimental"
  | "xrusov";

export type HeatingType = "kombi" | "merkezi" | "kondisioner" | "yoxdur";

export type ViewType = "deniz" | "park" | "seher_heyet";

export type ParkingType = "yeralti_qaraj" | "heyet_parkinq" | "yoxdur";

export type AreaProfile = "cixaris_xalis" | "elan_umumi" | "mtk_muqavile";

export interface AreaTransparencySummary {
  declaredAreaSqm: number;
  effectiveAreaSqm: number;
  estimatedDeedAreaSqm: number;
  areaProfile: AreaProfile;
  balconyAreaSqm: number | null;
  shrinkagePct: number;
  adjustmentAzn: number;
  explanationAz: string;
}

export type FurnitureCategory =
  | "metbex"
  | "qonaq_otagi"
  | "yataq_otagi"
  | "meiset_texnikasi"
  | "kombi_istilik"
  | "ofis_diger";

export type FurnitureBrandTier = "ekonom" | "standart" | "premium";

export type FurnitureCondition =
  | "yeni_ela"
  | "yaxsi"
  | "orta"
  | "kohne_temire_ehtiyacli";

export interface FurnitureItemInput {
  category: FurnitureCategory;
  nameAz?: string;
  brandTier: FurnitureBrandTier;
  condition: FurnitureCondition;
  ageYears: number;
  quantity: number;
}

export interface FurnitureItemBreakdown {
  category: FurnitureCategory;
  categoryLabelAz: string;
  nameAz: string;
  brandTier: FurnitureBrandTier;
  condition: FurnitureCondition;
  ageYears: number;
  quantity: number;
  baseUnitPriceAzn: number;
  conditionMultiplier: number;
  ageDepreciationFactor: number;
  unitValueAzn: number;
  totalValueAzn: number;
  isQuickPackage?: boolean;
}

export interface FurnitureValuationSummary {
  mode: "none" | "itemized" | "quick_package";
  totalRawAzn: number;
  totalCappedAzn: number;
  capApplied: boolean;
  capLimitAzn: number;
  items: FurnitureItemBreakdown[];
  confidenceDelta: number;
  warnings: string[];
}

export interface WaterfallStep {
  key: string;
  labelAz: string;
  deltaAzn: number;
  multiplier?: number;
  runningTotalAzn: number;
  category?: "property" | "furniture" | "total";
  noteAz?: string;
}

export interface PhotoAnalysisItem {
  photoId: string;
  repairLevel: RepairLevel;
  repairScore: number;
  detectedFurniture: boolean;
  metrics: PixelMetrics;
}

export interface PhotoAnalysisSummary {
  photoCount: number;
  repairLevel: RepairLevel;
  repairScore: number;
  detectedFurniturePresent: boolean;
  confidence: number;
  source: "pixel_heuristic" | "ai_vision";
  engineLabelAz?: string;
  exteriorSkippedCount?: number;
  notesAz: string[];
  perPhoto?: PhotoAnalysisItem[];
}

export interface UploadedPhotoRecord {
  id: string;
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  pixelMetrics: PixelMetrics | null;
  inferredRepairLevel: RepairLevel | null;
  inferredRepairScore: number | null;
  detectedFurniture: boolean | null;
}

export interface ComparableListingItem {
  id: string;
  titleAz: string;
  cityNameAz: string;
  districtNameAz: string | null;
  microDistrictNameAz: string | null;
  propertyType: PropertyType;
  areaSqm: number;
  rooms: number;
  floor?: number | null;
  totalFloors?: number | null;
  repairLevel: RepairLevel;
  documentType: DocumentType;
  priceAzn: number;
  pricePerSqmAzn: number;
  sourcePortal: string;
  sourceUrl: string | null;
  similarityScore: number;
  duplicateCount?: number;
  duplicatePortals?: string[];
  minClusterPriceAzn?: number;
  maxClusterPriceAzn?: number;
  priceSpreadAzn?: number;
}

export interface DistrictComparisonBar {
  key:
    | "property"
    | "asking"
    | "comparables_median"
    | "micro"
    | "district"
    | "neighbors"
    | "city";
  labelAz: string;
  pricePerSqmAzn: number;
}

export interface ComparablesSummary {
  count: number;
  compCount: number;
  minPricePerSqmAzn: number;
  minPricePerSqm: number;
  medianPricePerSqmAzn: number;
  medianPricePerSqm: number;
  maxPricePerSqmAzn: number;
  maxPricePerSqm: number;
  avgPricePerSqmAzn: number;
  avgPricePerSqm: number;
  percentileRank: number | null;
  percentilePosition: number | null;
  verdict: "ucuz" | "bazar_qiymeti" | "baha" | "melumat_azdir";
  verdictLabelAz: string;
  askingVerdict: string;
  askingDiffPct: number | null;
  widenedSearch?: boolean;
  usedNeighborFallback?: boolean;
  scopeLabelAz?: string;
  deduplicationStats?: {
    rawCount: number;
    uniqueCount: number;
    mergedDuplicatesCount: number;
    rawMedianPricePerSqmAzn: number;
    dedupedMedianPricePerSqmAzn: number;
  };
  districtBenchmarks?: DistrictComparisonBar[];
  items: ComparableListingItem[];
}

export interface MortgagePlanBreakdown {
  program: "standart" | "mida";
  labelAz: string;
  eligible: boolean;
  ineligibilityReasonAz: string | null;
  propertyPriceAzn: number;
  downPaymentPct: number;
  downPaymentAzn: number;
  loanAmountAzn: number;
  annualRatePct: number;
  termYears: number;
  monthlyPaymentAzn: number;
  totalPaymentAzn: number;
  totalInterestAzn: number;
}

export interface MortgageYieldSummary {
  standart: MortgagePlanBreakdown;
  mida: MortgagePlanBreakdown;
  isMortgageEligible: boolean;
  ineligibilityReasonAz: string | null;
  estimatedMonthlyRentAzn: number;
  monthlyRentAzn: number;
  estimatedAnnualRentAzn: number;
  annualNetRentAzn: number;
  grossRentalYieldPct: number;
  annualYieldPct: number;
  netRentalYieldPct: number;
  paybackYears: number;
  netPaybackYears: number;
}

export interface ValuationInput {
  cityOrRegion: string;
  district?: string | null;
  microDistrict?: string | null;
  streetAddress?: string | null;
  metroMinutes?: number;
  propertyType: PropertyType;
  buildingProject?: BuildingProjectType;
  areaSqm: number;
  areaProfile?: AreaProfile;
  deedAreaSqm?: number;
  balconyAreaSqm?: number;
  landSot?: number;
  rooms: number;
  floor?: number;
  totalFloors?: number;
  hasElevator?: boolean;
  documentType: DocumentType;
  repairLevel: RepairLevel;
  heatingType?: HeatingType;
  ceilingHeightM?: number;
  buildingAgeYears?: number;
  viewType?: ViewType;
  parkingType?: ParkingType;
  isMortgageEligible?: boolean;
  isFurnished: boolean;
  quickFurnishedMode?: boolean;
  quickFurnitureCondition?: FurnitureCondition;
  furnitureItems?: FurnitureItemInput[];
  photoIds?: string[];
  askingPriceAzn?: number;
  sourceUrl?: string;
}

export interface ValuationResult {
  minPriceAzn: number;
  estimatedPriceAzn: number;
  maxPriceAzn: number;
  propertyOnlyAzn: number;
  furnitureValueAzn: number;
  pricePerSqmAzn: number;
  districtAvgPerSqmAzn: number;
  confidenceScore: number;
  confidenceLabel: string;
  waterfall: WaterfallStep[];
  photoAnalysis: PhotoAnalysisSummary | null;
  furnitureBreakdown: FurnitureItemBreakdown[];
  comparablesSummary: ComparablesSummary | null;
  mortgageYield: MortgageYieldSummary;
  areaTransparency?: AreaTransparencySummary;
  warnings: string[];
  resolvedLocation?: {
    citySlug: string;
    cityNameAz: string;
    districtSlug: string | null;
    districtNameAz: string | null;
    microDistrictSlug: string | null;
    microDistrictNameAz: string | null;
    resolvedLevel: "micro_district" | "district" | "region";
    resolvedLabelAz: string;
  };
}
