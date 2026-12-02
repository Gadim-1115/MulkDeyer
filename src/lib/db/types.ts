export type UserRole = "USER" | "ADMIN";
export type PlanTier = "FREE" | "PRO" | "AGENCY";

export type PropertyType =
  | "yeni_tikili"
  | "kohne_tikili"
  | "heyet_evi"
  | "bag_evi"
  | "ofis_kommersiya";

export type DocumentType =
  | "cixaris"
  | "muqavile"
  | "belediyye"
  | "senedsiz"
  | "namelum";

export type RepairLevel =
  | "temirsiz"
  | "orta"
  | "yaxsi"
  | "ela_dizayner";

export type ValuationMode = "manual" | "url";

export type BillingCycle = "monthly" | "annual";
export type SubscriptionStatus = "active" | "cancelled" | "expired" | "past_due";
export type PaymentIntentStatus = "pending" | "succeeded" | "failed" | "cancelled";
export type PromoCodeType = "BONUS_CREDITS" | "PERCENT_DISCOUNT";

export interface PixelMetrics {
  meanLuminance: number;
  contrastStdDev: number;
  sharpnessScore: number;
  warmthRatio: number;
  spatialVariance: number;
  colorSaturation: number;
}

export interface JsonObject {
  [key: string]: unknown;
}
