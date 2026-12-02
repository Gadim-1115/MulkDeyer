import "server-only";
import type { DatabaseSync } from "node:sqlite";
import type { Pool } from "pg";

const SQLITE_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "users" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "preferred_region" TEXT,
    "role" TEXT NOT NULL DEFAULT 'USER',
    "plan_tier" TEXT NOT NULL DEFAULT 'FREE',
    "credits" INTEGER NOT NULL DEFAULT 5,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "last_login_at" INTEGER,
    "created_at" INTEGER NOT NULL,
    "updated_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_email_uidx" ON "users" ("email")`,

  `CREATE TABLE IF NOT EXISTS "sessions" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "token_hash" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "expires_at" INTEGER NOT NULL,
    "revoked_at" INTEGER,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_hash_uidx" ON "sessions" ("token_hash")`,
  `CREATE INDEX IF NOT EXISTS "sessions_user_id_idx" ON "sessions" ("user_id")`,
  `CREATE INDEX IF NOT EXISTS "sessions_expires_at_idx" ON "sessions" ("expires_at")`,

  `CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "token_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" INTEGER NOT NULL,
    "used_at" INTEGER,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_tokens_token_hash_uidx" ON "password_reset_tokens" ("token_hash")`,
  `CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_id_idx" ON "password_reset_tokens" ("user_id")`,

  `CREATE TABLE IF NOT EXISTS "rate_limit_entries" (
    "key" TEXT PRIMARY KEY NOT NULL,
    "curr_count" INTEGER NOT NULL DEFAULT 0,
    "prev_count" INTEGER NOT NULL DEFAULT 0,
    "window_start" INTEGER NOT NULL,
    "expires_at" INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "rate_limit_entries_expires_at_idx" ON "rate_limit_entries" ("expires_at")`,

  `CREATE TABLE IF NOT EXISTS "district_benchmarks" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "benchmark_key" TEXT NOT NULL,
    "city_slug" TEXT NOT NULL,
    "city_name_az" TEXT NOT NULL,
    "district_slug" TEXT,
    "district_name_az" TEXT,
    "micro_district_slug" TEXT,
    "micro_district_name_az" TEXT,
    "property_type" TEXT NOT NULL,
    "base_price_per_sqm_azn" REAL NOT NULL,
    "land_price_per_sot_azn" REAL NOT NULL,
    "min_spread_pct" REAL NOT NULL,
    "max_spread_pct" REAL NOT NULL,
    "rental_yield_annual_pct" REAL NOT NULL,
    "annual_trend_pct" REAL NOT NULL,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "updated_at" INTEGER NOT NULL,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "district_benchmarks_key_uidx" ON "district_benchmarks" ("benchmark_key")`,
  `CREATE INDEX IF NOT EXISTS "district_benchmarks_loc_idx" ON "district_benchmarks" ("city_slug", "district_slug", "micro_district_slug")`,
  `CREATE INDEX IF NOT EXISTS "district_benchmarks_type_active_idx" ON "district_benchmarks" ("property_type", "is_active")`,

  `CREATE TABLE IF NOT EXISTS "comparable_listings" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "seed_key" TEXT,
    "title_az" TEXT NOT NULL,
    "city_slug" TEXT NOT NULL,
    "city_name_az" TEXT NOT NULL,
    "district_slug" TEXT,
    "district_name_az" TEXT,
    "micro_district_slug" TEXT,
    "micro_district_name_az" TEXT,
    "property_type" TEXT NOT NULL,
    "building_project" TEXT,
    "area_sqm" REAL NOT NULL,
    "land_sot" REAL,
    "rooms" INTEGER NOT NULL,
    "floor" INTEGER,
    "total_floors" INTEGER,
    "repair_level" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "price_azn" REAL NOT NULL,
    "price_per_sqm_azn" REAL NOT NULL,
    "source_portal" TEXT NOT NULL,
    "source_url" TEXT,
    "is_outlier" INTEGER NOT NULL DEFAULT 0,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "listed_at" INTEGER NOT NULL,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "comparable_listings_seed_key_uidx" ON "comparable_listings" ("seed_key")`,
  `CREATE INDEX IF NOT EXISTS "comparable_listings_city_type_active_idx" ON "comparable_listings" ("city_slug", "property_type", "is_active")`,
  `CREATE INDEX IF NOT EXISTS "comparable_listings_district_micro_idx" ON "comparable_listings" ("district_slug", "micro_district_slug")`,

  `CREATE TABLE IF NOT EXISTS "uploaded_photos" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "storage_key" TEXT NOT NULL,
    "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
    "guest_token_hash" TEXT,
    "valuation_id" TEXT,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL DEFAULT 'image/webp',
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "pixel_metrics" TEXT,
    "inferred_repair_level" TEXT,
    "inferred_repair_score" REAL,
    "detected_furniture" INTEGER,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "uploaded_photos_storage_key_uidx" ON "uploaded_photos" ("storage_key")`,
  `CREATE INDEX IF NOT EXISTS "uploaded_photos_user_id_idx" ON "uploaded_photos" ("user_id")`,
  `CREATE INDEX IF NOT EXISTS "uploaded_photos_valuation_id_idx" ON "uploaded_photos" ("valuation_id")`,

  `CREATE TABLE IF NOT EXISTS "valuations" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "share_token" TEXT,
    "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
    "guest_token_hash" TEXT,
    "mode" TEXT NOT NULL,
    "source_url" TEXT,
    "source_portal" TEXT,
    "asking_price_azn" REAL,
    "city_slug" TEXT NOT NULL,
    "city_name_az" TEXT NOT NULL,
    "district_slug" TEXT,
    "district_name_az" TEXT,
    "micro_district_slug" TEXT,
    "micro_district_name_az" TEXT,
    "property_type" TEXT NOT NULL,
    "building_project" TEXT,
    "area_sqm" REAL NOT NULL,
    "land_sot" REAL,
    "rooms" INTEGER NOT NULL,
    "floor" INTEGER,
    "total_floors" INTEGER,
    "document_type" TEXT NOT NULL,
    "repair_level" TEXT NOT NULL,
    "is_furnished" INTEGER NOT NULL DEFAULT 0,
    "input_payload" TEXT NOT NULL,
    "min_price_azn" REAL NOT NULL,
    "estimated_price_azn" REAL NOT NULL,
    "max_price_azn" REAL NOT NULL,
    "property_only_azn" REAL NOT NULL,
    "furniture_value_azn" REAL NOT NULL DEFAULT 0,
    "price_per_sqm_azn" REAL NOT NULL,
    "district_avg_per_sqm_azn" REAL NOT NULL,
    "confidence_score" INTEGER NOT NULL,
    "confidence_label" TEXT NOT NULL,
    "result_payload" TEXT NOT NULL,
    "share_revoked_at" INTEGER,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "valuations_share_token_uidx" ON "valuations" ("share_token")`,
  `CREATE INDEX IF NOT EXISTS "valuations_user_created_idx" ON "valuations" ("user_id", "created_at")`,
  `CREATE INDEX IF NOT EXISTS "valuations_city_district_idx" ON "valuations" ("city_slug", "district_slug")`,

  `CREATE TABLE IF NOT EXISTS "favorites" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "valuation_id" TEXT NOT NULL REFERENCES "valuations"("id") ON DELETE CASCADE,
    "note" TEXT,
    "created_at" INTEGER NOT NULL,
    "updated_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "favorites_user_valuation_uidx" ON "favorites" ("user_id", "valuation_id")`,

  `CREATE TABLE IF NOT EXISTS "subscription_plans" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "code" TEXT NOT NULL,
    "name_az" TEXT NOT NULL,
    "description_az" TEXT NOT NULL,
    "monthly_price_azn" REAL NOT NULL,
    "annual_price_azn" REAL NOT NULL,
    "monthly_credits" INTEGER NOT NULL,
    "max_photos_per_valuation" INTEGER NOT NULL,
    "allow_url_analysis" INTEGER NOT NULL DEFAULT 1,
    "allow_pdf_certificate" INTEGER NOT NULL DEFAULT 0,
    "allow_api_access" INTEGER NOT NULL DEFAULT 0,
    "features_az" TEXT NOT NULL,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "subscription_plans_code_uidx" ON "subscription_plans" ("code")`,

  `CREATE TABLE IF NOT EXISTS "subscriptions" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "plan_id" TEXT NOT NULL REFERENCES "subscription_plans"("id"),
    "plan_code" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "billing_cycle" TEXT NOT NULL,
    "current_period_start" INTEGER NOT NULL,
    "current_period_end" INTEGER NOT NULL,
    "cancelled_at" INTEGER,
    "created_at" INTEGER NOT NULL,
    "updated_at" INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "subscriptions_user_status_idx" ON "subscriptions" ("user_id", "status")`,

  `CREATE TABLE IF NOT EXISTS "payment_intents" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "plan_id" TEXT NOT NULL REFERENCES "subscription_plans"("id"),
    "plan_code" TEXT NOT NULL,
    "billing_cycle" TEXT NOT NULL,
    "promo_code_id" TEXT,
    "base_amount_azn" REAL NOT NULL,
    "discount_azn" REAL NOT NULL DEFAULT 0,
    "final_amount_azn" REAL NOT NULL,
    "credits_to_grant" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'AZN',
    "status" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_intent_id" TEXT,
    "fulfilled_at" INTEGER,
    "created_at" INTEGER NOT NULL,
    "updated_at" INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "payment_intents_user_created_idx" ON "payment_intents" ("user_id", "created_at")`,
  `CREATE INDEX IF NOT EXISTS "payment_intents_status_idx" ON "payment_intents" ("status")`,

  `CREATE TABLE IF NOT EXISTS "payment_events" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "payment_intent_id" TEXT NOT NULL REFERENCES "payment_intents"("id") ON DELETE CASCADE,
    "provider_event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload_json" TEXT NOT NULL,
    "processed_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "payment_events_provider_event_uidx" ON "payment_events" ("provider_event_id")`,

  `CREATE TABLE IF NOT EXISTS "credit_ledger" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "idempotency_key" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "credit_ledger_idempotency_uidx" ON "credit_ledger" ("idempotency_key")`,
  `CREATE INDEX IF NOT EXISTS "credit_ledger_user_created_idx" ON "credit_ledger" ("user_id", "created_at")`,

  `CREATE TABLE IF NOT EXISTS "promo_codes" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" REAL NOT NULL,
    "max_uses" INTEGER NOT NULL,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "expires_at" INTEGER,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "promo_codes_code_uidx" ON "promo_codes" ("code")`,

  `CREATE TABLE IF NOT EXISTS "promo_redemptions" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "promo_code_id" TEXT NOT NULL REFERENCES "promo_codes"("id") ON DELETE CASCADE,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "payment_intent_id" TEXT,
    "credits_granted" INTEGER NOT NULL DEFAULT 0,
    "redeemed_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "promo_redemptions_promo_user_uidx" ON "promo_redemptions" ("promo_code_id", "user_id")`,

  `CREATE TABLE IF NOT EXISTS "agency_api_keys" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "name" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "key_prefix" TEXT NOT NULL,
    "last_used_at" INTEGER,
    "revoked_at" INTEGER,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "agency_api_keys_key_hash_uidx" ON "agency_api_keys" ("key_hash")`,
  `CREATE INDEX IF NOT EXISTS "agency_api_keys_user_id_idx" ON "agency_api_keys" ("user_id")`,

  `CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "actor_user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "details" TEXT,
    "ip_address" TEXT,
    "created_at" INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs" ("created_at")`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_actor_user_id_idx" ON "audit_logs" ("actor_user_id")`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_action_idx" ON "audit_logs" ("action")`,

  `CREATE TABLE IF NOT EXISTS "feature_flags" (
    "key" TEXT PRIMARY KEY NOT NULL,
    "enabled" INTEGER NOT NULL DEFAULT 0,
    "description_az" TEXT NOT NULL,
    "updated_by_user_id" TEXT,
    "updated_at" INTEGER NOT NULL
  )`,
];

const PG_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "users" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "preferred_region" TEXT,
    "role" TEXT NOT NULL DEFAULT 'USER',
    "plan_tier" TEXT NOT NULL DEFAULT 'FREE',
    "credits" INTEGER NOT NULL DEFAULT 5,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "last_login_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_email_uidx" ON "users" ("email")`,

  `CREATE TABLE IF NOT EXISTS "sessions" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "token_hash" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_hash_uidx" ON "sessions" ("token_hash")`,
  `CREATE INDEX IF NOT EXISTS "sessions_user_id_idx" ON "sessions" ("user_id")`,
  `CREATE INDEX IF NOT EXISTS "sessions_expires_at_idx" ON "sessions" ("expires_at")`,

  `CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "token_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_tokens_token_hash_uidx" ON "password_reset_tokens" ("token_hash")`,
  `CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_id_idx" ON "password_reset_tokens" ("user_id")`,

  `CREATE TABLE IF NOT EXISTS "rate_limit_entries" (
    "key" TEXT PRIMARY KEY NOT NULL,
    "curr_count" INTEGER NOT NULL DEFAULT 0,
    "prev_count" INTEGER NOT NULL DEFAULT 0,
    "window_start" BIGINT NOT NULL,
    "expires_at" BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "rate_limit_entries_expires_at_idx" ON "rate_limit_entries" ("expires_at")`,

  `CREATE TABLE IF NOT EXISTS "district_benchmarks" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "benchmark_key" TEXT NOT NULL,
    "city_slug" TEXT NOT NULL,
    "city_name_az" TEXT NOT NULL,
    "district_slug" TEXT,
    "district_name_az" TEXT,
    "micro_district_slug" TEXT,
    "micro_district_name_az" TEXT,
    "property_type" TEXT NOT NULL,
    "base_price_per_sqm_azn" DOUBLE PRECISION NOT NULL,
    "land_price_per_sot_azn" DOUBLE PRECISION NOT NULL,
    "min_spread_pct" DOUBLE PRECISION NOT NULL,
    "max_spread_pct" DOUBLE PRECISION NOT NULL,
    "rental_yield_annual_pct" DOUBLE PRECISION NOT NULL,
    "annual_trend_pct" DOUBLE PRECISION NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "district_benchmarks_key_uidx" ON "district_benchmarks" ("benchmark_key")`,
  `CREATE INDEX IF NOT EXISTS "district_benchmarks_loc_idx" ON "district_benchmarks" ("city_slug", "district_slug", "micro_district_slug")`,
  `CREATE INDEX IF NOT EXISTS "district_benchmarks_type_active_idx" ON "district_benchmarks" ("property_type", "is_active")`,

  `CREATE TABLE IF NOT EXISTS "comparable_listings" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "seed_key" TEXT,
    "title_az" TEXT NOT NULL,
    "city_slug" TEXT NOT NULL,
    "city_name_az" TEXT NOT NULL,
    "district_slug" TEXT,
    "district_name_az" TEXT,
    "micro_district_slug" TEXT,
    "micro_district_name_az" TEXT,
    "property_type" TEXT NOT NULL,
    "building_project" TEXT,
    "area_sqm" DOUBLE PRECISION NOT NULL,
    "land_sot" DOUBLE PRECISION,
    "rooms" INTEGER NOT NULL,
    "floor" INTEGER,
    "total_floors" INTEGER,
    "repair_level" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "price_azn" DOUBLE PRECISION NOT NULL,
    "price_per_sqm_azn" DOUBLE PRECISION NOT NULL,
    "source_portal" TEXT NOT NULL,
    "source_url" TEXT,
    "is_outlier" BOOLEAN NOT NULL DEFAULT FALSE,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "listed_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "comparable_listings_seed_key_uidx" ON "comparable_listings" ("seed_key")`,
  `CREATE INDEX IF NOT EXISTS "comparable_listings_city_type_active_idx" ON "comparable_listings" ("city_slug", "property_type", "is_active")`,
  `CREATE INDEX IF NOT EXISTS "comparable_listings_district_micro_idx" ON "comparable_listings" ("district_slug", "micro_district_slug")`,

  `CREATE TABLE IF NOT EXISTS "uploaded_photos" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "storage_key" TEXT NOT NULL,
    "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
    "guest_token_hash" TEXT,
    "valuation_id" TEXT,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL DEFAULT 'image/webp',
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "pixel_metrics" JSONB,
    "inferred_repair_level" TEXT,
    "inferred_repair_score" DOUBLE PRECISION,
    "detected_furniture" BOOLEAN,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "uploaded_photos_storage_key_uidx" ON "uploaded_photos" ("storage_key")`,
  `CREATE INDEX IF NOT EXISTS "uploaded_photos_user_id_idx" ON "uploaded_photos" ("user_id")`,
  `CREATE INDEX IF NOT EXISTS "uploaded_photos_valuation_id_idx" ON "uploaded_photos" ("valuation_id")`,

  `CREATE TABLE IF NOT EXISTS "valuations" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "share_token" TEXT,
    "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
    "guest_token_hash" TEXT,
    "mode" TEXT NOT NULL,
    "source_url" TEXT,
    "source_portal" TEXT,
    "asking_price_azn" DOUBLE PRECISION,
    "city_slug" TEXT NOT NULL,
    "city_name_az" TEXT NOT NULL,
    "district_slug" TEXT,
    "district_name_az" TEXT,
    "micro_district_slug" TEXT,
    "micro_district_name_az" TEXT,
    "property_type" TEXT NOT NULL,
    "building_project" TEXT,
    "area_sqm" DOUBLE PRECISION NOT NULL,
    "land_sot" DOUBLE PRECISION,
    "rooms" INTEGER NOT NULL,
    "floor" INTEGER,
    "total_floors" INTEGER,
    "document_type" TEXT NOT NULL,
    "repair_level" TEXT NOT NULL,
    "is_furnished" BOOLEAN NOT NULL DEFAULT FALSE,
    "input_payload" JSONB NOT NULL,
    "min_price_azn" DOUBLE PRECISION NOT NULL,
    "estimated_price_azn" DOUBLE PRECISION NOT NULL,
    "max_price_azn" DOUBLE PRECISION NOT NULL,
    "property_only_azn" DOUBLE PRECISION NOT NULL,
    "furniture_value_azn" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "price_per_sqm_azn" DOUBLE PRECISION NOT NULL,
    "district_avg_per_sqm_azn" DOUBLE PRECISION NOT NULL,
    "confidence_score" INTEGER NOT NULL,
    "confidence_label" TEXT NOT NULL,
    "result_payload" JSONB NOT NULL,
    "share_revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "valuations_share_token_uidx" ON "valuations" ("share_token")`,
  `CREATE INDEX IF NOT EXISTS "valuations_user_created_idx" ON "valuations" ("user_id", "created_at")`,
  `CREATE INDEX IF NOT EXISTS "valuations_city_district_idx" ON "valuations" ("city_slug", "district_slug")`,

  `CREATE TABLE IF NOT EXISTS "favorites" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "valuation_id" TEXT NOT NULL REFERENCES "valuations"("id") ON DELETE CASCADE,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "favorites_user_valuation_uidx" ON "favorites" ("user_id", "valuation_id")`,

  `CREATE TABLE IF NOT EXISTS "subscription_plans" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "code" TEXT NOT NULL,
    "name_az" TEXT NOT NULL,
    "description_az" TEXT NOT NULL,
    "monthly_price_azn" DOUBLE PRECISION NOT NULL,
    "annual_price_azn" DOUBLE PRECISION NOT NULL,
    "monthly_credits" INTEGER NOT NULL,
    "max_photos_per_valuation" INTEGER NOT NULL,
    "allow_url_analysis" BOOLEAN NOT NULL DEFAULT TRUE,
    "allow_pdf_certificate" BOOLEAN NOT NULL DEFAULT FALSE,
    "allow_api_access" BOOLEAN NOT NULL DEFAULT FALSE,
    "features_az" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "subscription_plans_code_uidx" ON "subscription_plans" ("code")`,

  `CREATE TABLE IF NOT EXISTS "subscriptions" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "plan_id" TEXT NOT NULL REFERENCES "subscription_plans"("id"),
    "plan_code" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "billing_cycle" TEXT NOT NULL,
    "current_period_start" TIMESTAMPTZ NOT NULL,
    "current_period_end" TIMESTAMPTZ NOT NULL,
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "subscriptions_user_status_idx" ON "subscriptions" ("user_id", "status")`,

  `CREATE TABLE IF NOT EXISTS "payment_intents" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "plan_id" TEXT NOT NULL REFERENCES "subscription_plans"("id"),
    "plan_code" TEXT NOT NULL,
    "billing_cycle" TEXT NOT NULL,
    "promo_code_id" TEXT,
    "base_amount_azn" DOUBLE PRECISION NOT NULL,
    "discount_azn" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "final_amount_azn" DOUBLE PRECISION NOT NULL,
    "credits_to_grant" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'AZN',
    "status" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_intent_id" TEXT,
    "fulfilled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "payment_intents_user_created_idx" ON "payment_intents" ("user_id", "created_at")`,
  `CREATE INDEX IF NOT EXISTS "payment_intents_status_idx" ON "payment_intents" ("status")`,

  `CREATE TABLE IF NOT EXISTS "payment_events" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "payment_intent_id" TEXT NOT NULL REFERENCES "payment_intents"("id") ON DELETE CASCADE,
    "provider_event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload_json" JSONB NOT NULL,
    "processed_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "payment_events_provider_event_uidx" ON "payment_events" ("provider_event_id")`,

  `CREATE TABLE IF NOT EXISTS "credit_ledger" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "idempotency_key" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "credit_ledger_idempotency_uidx" ON "credit_ledger" ("idempotency_key")`,
  `CREATE INDEX IF NOT EXISTS "credit_ledger_user_created_idx" ON "credit_ledger" ("user_id", "created_at")`,

  `CREATE TABLE IF NOT EXISTS "promo_codes" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "max_uses" INTEGER NOT NULL,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "expires_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "promo_codes_code_uidx" ON "promo_codes" ("code")`,

  `CREATE TABLE IF NOT EXISTS "promo_redemptions" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "promo_code_id" TEXT NOT NULL REFERENCES "promo_codes"("id") ON DELETE CASCADE,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "payment_intent_id" TEXT,
    "credits_granted" INTEGER NOT NULL DEFAULT 0,
    "redeemed_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "promo_redemptions_promo_user_uidx" ON "promo_redemptions" ("promo_code_id", "user_id")`,

  `CREATE TABLE IF NOT EXISTS "agency_api_keys" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "name" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "key_prefix" TEXT NOT NULL,
    "last_used_at" TIMESTAMPTZ,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "agency_api_keys_key_hash_uidx" ON "agency_api_keys" ("key_hash")`,
  `CREATE INDEX IF NOT EXISTS "agency_api_keys_user_id_idx" ON "agency_api_keys" ("user_id")`,

  `CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "actor_user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "details" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs" ("created_at")`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_actor_user_id_idx" ON "audit_logs" ("actor_user_id")`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_action_idx" ON "audit_logs" ("action")`,

  `CREATE TABLE IF NOT EXISTS "feature_flags" (
    "key" TEXT PRIMARY KEY NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "description_az" TEXT NOT NULL,
    "updated_by_user_id" TEXT,
    "updated_at" TIMESTAMPTZ NOT NULL
  )`,
];

export function bootstrapSqlite(sqlite: DatabaseSync): void {
  sqlite.exec("BEGIN IMMEDIATE");
  try {
    for (const stmt of SQLITE_DDL_STATEMENTS) {
      sqlite.exec(stmt);
    }
    sqlite.exec("COMMIT");
  } catch (err) {
    try {
      sqlite.exec("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export async function bootstrapPostgres(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const stmt of PG_DDL_STATEMENTS) {
      await client.query(stmt);
    }
    await client.query("COMMIT");
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}
