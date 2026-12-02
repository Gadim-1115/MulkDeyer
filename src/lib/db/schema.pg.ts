import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  BillingCycle,
  DocumentType,
  JsonObject,
  PaymentIntentStatus,
  PixelMetrics,
  PlanTier,
  PromoCodeType,
  PropertyType,
  RepairLevel,
  SubscriptionStatus,
  UserRole,
  ValuationMode,
} from "./types";

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    preferredRegion: text("preferred_region"),
    role: text("role").$type<UserRole>().notNull().default("USER"),
    planTier: text("plan_tier").$type<PlanTier>().notNull().default("FREE"),
    credits: integer("credits").notNull().default(5),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("users_email_uidx").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_uidx").on(t.tokenHash),
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("password_reset_tokens_token_hash_uidx").on(t.tokenHash),
    index("password_reset_tokens_user_id_idx").on(t.userId),
  ],
);

export const rateLimitEntries = pgTable(
  "rate_limit_entries",
  {
    key: text("key").primaryKey(),
    currCount: integer("curr_count").notNull().default(0),
    prevCount: integer("prev_count").notNull().default(0),
    windowStart: bigint("window_start", { mode: "number" }).notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
  },
  (t) => [index("rate_limit_entries_expires_at_idx").on(t.expiresAt)],
);

export const districtBenchmarks = pgTable(
  "district_benchmarks",
  {
    id: text("id").primaryKey(),
    benchmarkKey: text("benchmark_key").notNull(),
    citySlug: text("city_slug").notNull(),
    cityNameAz: text("city_name_az").notNull(),
    districtSlug: text("district_slug"),
    districtNameAz: text("district_name_az"),
    microDistrictSlug: text("micro_district_slug"),
    microDistrictNameAz: text("micro_district_name_az"),
    propertyType: text("property_type").$type<PropertyType>().notNull(),
    basePricePerSqmAzn: doublePrecision("base_price_per_sqm_azn").notNull(),
    landPricePerSotAzn: doublePrecision("land_price_per_sot_azn").notNull(),
    minSpreadPct: doublePrecision("min_spread_pct").notNull(),
    maxSpreadPct: doublePrecision("max_spread_pct").notNull(),
    rentalYieldAnnualPct: doublePrecision("rental_yield_annual_pct").notNull(),
    annualTrendPct: doublePrecision("annual_trend_pct").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("district_benchmarks_key_uidx").on(t.benchmarkKey),
    index("district_benchmarks_loc_idx").on(t.citySlug, t.districtSlug, t.microDistrictSlug),
    index("district_benchmarks_type_active_idx").on(t.propertyType, t.isActive),
  ],
);

export const comparableListings = pgTable(
  "comparable_listings",
  {
    id: text("id").primaryKey(),
    seedKey: text("seed_key"),
    titleAz: text("title_az").notNull(),
    citySlug: text("city_slug").notNull(),
    cityNameAz: text("city_name_az").notNull(),
    districtSlug: text("district_slug"),
    districtNameAz: text("district_name_az"),
    microDistrictSlug: text("micro_district_slug"),
    microDistrictNameAz: text("micro_district_name_az"),
    propertyType: text("property_type").$type<PropertyType>().notNull(),
    buildingProject: text("building_project"),
    areaSqm: doublePrecision("area_sqm").notNull(),
    landSot: doublePrecision("land_sot"),
    rooms: integer("rooms").notNull(),
    floor: integer("floor"),
    totalFloors: integer("total_floors"),
    repairLevel: text("repair_level").$type<RepairLevel>().notNull(),
    documentType: text("document_type").$type<DocumentType>().notNull(),
    priceAzn: doublePrecision("price_azn").notNull(),
    pricePerSqmAzn: doublePrecision("price_per_sqm_azn").notNull(),
    sourcePortal: text("source_portal").notNull(),
    sourceUrl: text("source_url"),
    isOutlier: boolean("is_outlier").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    listedAt: timestamp("listed_at", { mode: "date", withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("comparable_listings_seed_key_uidx").on(t.seedKey),
    index("comparable_listings_city_type_active_idx").on(t.citySlug, t.propertyType, t.isActive),
    index("comparable_listings_district_micro_idx").on(t.districtSlug, t.microDistrictSlug),
  ],
);

export const uploadedPhotos = pgTable(
  "uploaded_photos",
  {
    id: text("id").primaryKey(),
    storageKey: text("storage_key").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    guestTokenHash: text("guest_token_hash"),
    valuationId: text("valuation_id"),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull().default("image/webp"),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    pixelMetrics: jsonb("pixel_metrics").$type<PixelMetrics | null>(),
    inferredRepairLevel: text("inferred_repair_level").$type<RepairLevel | null>(),
    inferredRepairScore: doublePrecision("inferred_repair_score"),
    detectedFurniture: boolean("detected_furniture"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("uploaded_photos_storage_key_uidx").on(t.storageKey),
    index("uploaded_photos_user_id_idx").on(t.userId),
    index("uploaded_photos_valuation_id_idx").on(t.valuationId),
  ],
);

export const valuations = pgTable(
  "valuations",
  {
    id: text("id").primaryKey(),
    shareToken: text("share_token"),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    guestTokenHash: text("guest_token_hash"),
    mode: text("mode").$type<ValuationMode>().notNull(),
    sourceUrl: text("source_url"),
    sourcePortal: text("source_portal"),
    askingPriceAzn: doublePrecision("asking_price_azn"),
    citySlug: text("city_slug").notNull(),
    cityNameAz: text("city_name_az").notNull(),
    districtSlug: text("district_slug"),
    districtNameAz: text("district_name_az"),
    microDistrictSlug: text("micro_district_slug"),
    microDistrictNameAz: text("micro_district_name_az"),
    propertyType: text("property_type").$type<PropertyType>().notNull(),
    buildingProject: text("building_project"),
    areaSqm: doublePrecision("area_sqm").notNull(),
    landSot: doublePrecision("land_sot"),
    rooms: integer("rooms").notNull(),
    floor: integer("floor"),
    totalFloors: integer("total_floors"),
    documentType: text("document_type").$type<DocumentType>().notNull(),
    repairLevel: text("repair_level").$type<RepairLevel>().notNull(),
    isFurnished: boolean("is_furnished").notNull().default(false),
    inputPayload: jsonb("input_payload").$type<JsonObject>().notNull(),
    minPriceAzn: doublePrecision("min_price_azn").notNull(),
    estimatedPriceAzn: doublePrecision("estimated_price_azn").notNull(),
    maxPriceAzn: doublePrecision("max_price_azn").notNull(),
    propertyOnlyAzn: doublePrecision("property_only_azn").notNull(),
    furnitureValueAzn: doublePrecision("furniture_value_azn").notNull().default(0),
    pricePerSqmAzn: doublePrecision("price_per_sqm_azn").notNull(),
    districtAvgPerSqmAzn: doublePrecision("district_avg_per_sqm_azn").notNull(),
    confidenceScore: integer("confidence_score").notNull(),
    confidenceLabel: text("confidence_label").notNull(),
    resultPayload: jsonb("result_payload").$type<JsonObject>().notNull(),
    shareRevokedAt: timestamp("share_revoked_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("valuations_share_token_uidx").on(t.shareToken),
    index("valuations_user_created_idx").on(t.userId, t.createdAt),
    index("valuations_city_district_idx").on(t.citySlug, t.districtSlug),
  ],
);

export const favorites = pgTable(
  "favorites",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    valuationId: text("valuation_id")
      .notNull()
      .references(() => valuations.id, { onDelete: "cascade" }),
    note: text("note"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("favorites_user_valuation_uidx").on(t.userId, t.valuationId)],
);

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: text("id").primaryKey(),
    code: text("code").$type<PlanTier>().notNull(),
    nameAz: text("name_az").notNull(),
    descriptionAz: text("description_az").notNull(),
    monthlyPriceAzn: doublePrecision("monthly_price_azn").notNull(),
    annualPriceAzn: doublePrecision("annual_price_azn").notNull(),
    monthlyCredits: integer("monthly_credits").notNull(),
    maxPhotosPerValuation: integer("max_photos_per_valuation").notNull(),
    allowUrlAnalysis: boolean("allow_url_analysis").notNull().default(true),
    allowPdfCertificate: boolean("allow_pdf_certificate").notNull().default(false),
    allowApiAccess: boolean("allow_api_access").notNull().default(false),
    featuresAz: jsonb("features_az").$type<string[]>().notNull(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("subscription_plans_code_uidx").on(t.code)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id),
    planCode: text("plan_code").$type<PlanTier>().notNull(),
    status: text("status").$type<SubscriptionStatus>().notNull(),
    billingCycle: text("billing_cycle").$type<BillingCycle>().notNull(),
    currentPeriodStart: timestamp("current_period_start", { mode: "date", withTimezone: true }).notNull(),
    currentPeriodEnd: timestamp("current_period_end", { mode: "date", withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [index("subscriptions_user_status_idx").on(t.userId, t.status)],
);

export const paymentIntents = pgTable(
  "payment_intents",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id),
    planCode: text("plan_code").$type<PlanTier>().notNull(),
    billingCycle: text("billing_cycle").$type<BillingCycle>().notNull(),
    promoCodeId: text("promo_code_id"),
    baseAmountAzn: doublePrecision("base_amount_azn").notNull(),
    discountAzn: doublePrecision("discount_azn").notNull().default(0),
    finalAmountAzn: doublePrecision("final_amount_azn").notNull(),
    creditsToGrant: integer("credits_to_grant").notNull(),
    currency: text("currency").notNull().default("AZN"),
    status: text("status").$type<PaymentIntentStatus>().notNull(),
    provider: text("provider").notNull(),
    providerIntentId: text("provider_intent_id"),
    fulfilledAt: timestamp("fulfilled_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    index("payment_intents_user_created_idx").on(t.userId, t.createdAt),
    index("payment_intents_status_idx").on(t.status),
  ],
);

export const paymentEvents = pgTable(
  "payment_events",
  {
    id: text("id").primaryKey(),
    paymentIntentId: text("payment_intent_id")
      .notNull()
      .references(() => paymentIntents.id, { onDelete: "cascade" }),
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    payloadJson: jsonb("payload_json").$type<JsonObject>().notNull(),
    processedAt: timestamp("processed_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("payment_events_provider_event_uidx").on(t.providerEventId)],
);

export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    delta: integer("delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    reason: text("reason").notNull(),
    referenceType: text("reference_type"),
    referenceId: text("reference_id"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("credit_ledger_idempotency_uidx").on(t.idempotencyKey),
    index("credit_ledger_user_created_idx").on(t.userId, t.createdAt),
  ],
);

export const promoCodes = pgTable(
  "promo_codes",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    type: text("type").$type<PromoCodeType>().notNull(),
    value: doublePrecision("value").notNull(),
    maxUses: integer("max_uses").notNull(),
    usedCount: integer("used_count").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("promo_codes_code_uidx").on(t.code)],
);

export const promoRedemptions = pgTable(
  "promo_redemptions",
  {
    id: text("id").primaryKey(),
    promoCodeId: text("promo_code_id")
      .notNull()
      .references(() => promoCodes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    paymentIntentId: text("payment_intent_id"),
    creditsGranted: integer("credits_granted").notNull().default(0),
    redeemedAt: timestamp("redeemed_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("promo_redemptions_promo_user_uidx").on(t.promoCodeId, t.userId)],
);

export const agencyApiKeys = pgTable(
  "agency_api_keys",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    lastUsedAt: timestamp("last_used_at", { mode: "date", withTimezone: true }),
    revokedAt: timestamp("revoked_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("agency_api_keys_key_hash_uidx").on(t.keyHash),
    index("agency_api_keys_user_id_idx").on(t.userId),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details").$type<JsonObject | null>(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [
    index("audit_logs_created_at_idx").on(t.createdAt),
    index("audit_logs_actor_user_id_idx").on(t.actorUserId),
    index("audit_logs_action_idx").on(t.action),
  ],
);

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  descriptionAz: text("description_az").notNull(),
  updatedByUserId: text("updated_by_user_id"),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull(),
});
