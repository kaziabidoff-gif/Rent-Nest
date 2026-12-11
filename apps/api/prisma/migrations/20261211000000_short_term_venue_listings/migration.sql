-- Module 1: Short-Term Venue & Stay Listings
--
-- Wrapped in one transaction so a failure leaves the database unchanged.
-- Existing short_term_details rows are backfilled before NOT NULL / CHECK constraints are added.

BEGIN;

-- CreateEnum
CREATE TYPE "ShortTermCategory" AS ENUM ('RESORT', 'SPORTS_TURF', 'SHORT_STAY_FLAT', 'MOVIE_THEATER', 'GAMING_ZONE', 'PARTY_HALL', 'PRIVATE_DINING');

-- CreateEnum
CREATE TYPE "PricingUnit" AS ENUM ('HOUR', 'SESSION', 'DAY');

-- CreateEnum
CREATE TYPE "ExtraChargeType" AS ENUM ('FLAT', 'PER_HOUR', 'PER_PERSON');

-- 1. Add the new columns as nullable so existing rows are accepted
ALTER TABLE "short_term_details"
ADD COLUMN "category" "ShortTermCategory",
ADD COLUMN "pricing_unit" "PricingUnit",
ADD COLUMN "session_duration_minutes" INTEGER,
ADD COLUMN "rules" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "cancellation_policy" TEXT;

-- 2. Backfill existing rows
-- 2a. Known demo listings (seeded by apps/api/prisma/seed.ts on features/interactive-map)
UPDATE "short_term_details"
SET "category" = 'PARTY_HALL', "pricing_unit" = 'HOUR'
WHERE "listing_id" = 'b1000000-0000-4000-8000-000000000007';

UPDATE "short_term_details"
SET "category" = 'SHORT_STAY_FLAT', "pricing_unit" = 'DAY', "maximum_duration" = 2
WHERE "listing_id" = 'b1000000-0000-4000-8000-000000000008';

-- 2b. Safe fallbacks for any other existing row
UPDATE "short_term_details" s
SET "category" = CASE WHEN l."property_type" = 'STAY' THEN 'SHORT_STAY_FLAT'::"ShortTermCategory" ELSE 'PARTY_HALL'::"ShortTermCategory" END
FROM "listings" l
WHERE l."id" = s."listing_id" AND s."category" IS NULL;

UPDATE "short_term_details"
SET "pricing_unit" = CASE WHEN "duration_unit" = 'HOUR' THEN 'HOUR'::"PricingUnit" ELSE 'DAY'::"PricingUnit" END
WHERE "pricing_unit" IS NULL;

UPDATE "short_term_details" SET "capacity" = 1 WHERE "capacity" IS NULL OR "capacity" < 1;

-- Clamp durations to the 2-day maximum (48 hours, or 2 days/nights) and keep minimum <= maximum
UPDATE "short_term_details"
SET "maximum_duration" = CASE WHEN "duration_unit" = 'HOUR' THEN 48 ELSE 2 END
WHERE "maximum_duration" IS NOT NULL
  AND "maximum_duration" > CASE WHEN "duration_unit" = 'HOUR' THEN 48 ELSE 2 END;

UPDATE "short_term_details" SET "maximum_duration" = NULL WHERE "maximum_duration" < 1;
UPDATE "short_term_details" SET "minimum_duration" = NULL WHERE "minimum_duration" < 1;
UPDATE "short_term_details"
SET "minimum_duration" = "maximum_duration"
WHERE "minimum_duration" IS NOT NULL AND "maximum_duration" IS NOT NULL AND "minimum_duration" > "maximum_duration";

-- 3. Now that every row has values, make the required columns NOT NULL
ALTER TABLE "short_term_details"
ALTER COLUMN "category" SET NOT NULL,
ALTER COLUMN "pricing_unit" SET NOT NULL,
ALTER COLUMN "capacity" SET NOT NULL;

-- CreateIndex
CREATE INDEX "short_term_details_category_idx" ON "short_term_details"("category");

-- 4. Business-rule constraints (also enforced in the API service)
ALTER TABLE "short_term_details"
ADD CONSTRAINT "short_term_details_capacity_positive_check" CHECK ("capacity" > 0),
ADD CONSTRAINT "short_term_details_session_duration_positive_check"
  CHECK ("session_duration_minutes" IS NULL OR "session_duration_minutes" > 0),
ADD CONSTRAINT "short_term_details_duration_range_check" CHECK (
  ("minimum_duration" IS NULL OR "minimum_duration" > 0)
  AND ("maximum_duration" IS NULL OR "maximum_duration" > 0)
  AND ("minimum_duration" IS NULL OR "maximum_duration" IS NULL OR "minimum_duration" <= "maximum_duration")
),
ADD CONSTRAINT "short_term_details_max_two_days_check" CHECK (
  "maximum_duration" IS NULL
  OR ("duration_unit" = 'HOUR' AND "maximum_duration" <= 48)
  OR ("duration_unit" IN ('DAY', 'NIGHT') AND "maximum_duration" <= 2)
);

-- 5. CreateTable: listing extra charges
CREATE TABLE "listing_extra_charges" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "charge_type" "ExtraChargeType" NOT NULL,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "listing_extra_charges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "listing_extra_charges_amount_non_negative_check" CHECK ("amount" >= 0)
);

-- CreateIndex
CREATE INDEX "listing_extra_charges_listing_id_idx" ON "listing_extra_charges"("listing_id");

-- AddForeignKey
ALTER TABLE "listing_extra_charges" ADD CONSTRAINT "listing_extra_charges_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. Reference data: venue and stay facilities (idempotent; existing names are left untouched)
INSERT INTO "amenities" ("id", "name") VALUES
  (gen_random_uuid(), 'Parking'),
  (gen_random_uuid(), 'Air conditioning'),
  (gen_random_uuid(), 'Wi-Fi'),
  (gen_random_uuid(), 'Restrooms'),
  (gen_random_uuid(), 'Generator backup'),
  (gen_random_uuid(), 'Wheelchair access'),
  (gen_random_uuid(), 'CCTV security'),
  (gen_random_uuid(), 'Sound system'),
  (gen_random_uuid(), 'Projector and screen'),
  (gen_random_uuid(), 'Stage'),
  (gen_random_uuid(), 'Catering available'),
  (gen_random_uuid(), 'Kitchen'),
  (gen_random_uuid(), 'Swimming pool'),
  (gen_random_uuid(), 'Floodlights'),
  (gen_random_uuid(), 'Changing rooms'),
  (gen_random_uuid(), 'Gaming consoles'),
  (gen_random_uuid(), 'Prayer room'),
  (gen_random_uuid(), 'Lift')
ON CONFLICT ("name") DO NOTHING;

COMMIT;
