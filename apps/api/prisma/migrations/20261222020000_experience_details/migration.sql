CREATE TYPE "ExperienceCategory" AS ENUM ('FOOD', 'CULTURE', 'NATURE', 'ADVENTURE', 'WATER', 'CRAFT', 'WELLNESS', 'NIGHTLIFE', 'OTHER');

CREATE TABLE "experience_details" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "category" "ExperienceCategory" NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "cutoff_minutes" INTEGER NOT NULL,
    "max_guests" INTEGER NOT NULL,
    "host_story" TEXT NOT NULL,
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "included" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "not_included" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "what_to_bring" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "restrictions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "itinerary" JSONB NOT NULL,
    "meeting_point" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "experience_details_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "experience_details_positive_check" CHECK ("duration_minutes" > 0 AND "cutoff_minutes" >= 0 AND "max_guests" > 0)
);

CREATE UNIQUE INDEX "experience_details_listing_id_key" ON "experience_details"("listing_id");
CREATE INDEX "experience_details_category_idx" ON "experience_details"("category");

ALTER TABLE "experience_details" ADD CONSTRAINT "experience_details_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
