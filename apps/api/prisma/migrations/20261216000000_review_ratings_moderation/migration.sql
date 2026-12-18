CREATE TYPE "ReviewModerationStatus" AS ENUM ('PUBLISHED', 'PENDING_REVIEW', 'REJECTED');
CREATE TYPE "ReviewReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

ALTER TABLE "reviews"
  ADD COLUMN "moderation_status" "ReviewModerationStatus" NOT NULL DEFAULT 'PUBLISHED',
  ADD COLUMN "ai_flag_reason" TEXT,
  ADD COLUMN "moderation_reason" TEXT,
  ADD COLUMN "moderated_by_id" UUID,
  ADD COLUMN "moderated_at" TIMESTAMPTZ(6),
  ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
  ADD CONSTRAINT "reviews_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DROP INDEX "reviews_listing_id_is_visible_created_at_idx";
CREATE INDEX "reviews_listing_id_moderation_status_is_visible_created_at_idx"
  ON "reviews"("listing_id", "moderation_status", "is_visible", "created_at");
CREATE INDEX "reviews_reviewer_id_created_at_idx" ON "reviews"("reviewer_id", "created_at");

CREATE TABLE "review_reports" (
  "id" UUID NOT NULL,
  "review_id" UUID NOT NULL,
  "reporter_id" UUID NOT NULL,
  "reason" VARCHAR(1000) NOT NULL,
  "status" "ReviewReportStatus" NOT NULL DEFAULT 'OPEN',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "review_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "review_reports_review_id_reporter_id_key" ON "review_reports"("review_id", "reporter_id");
CREATE INDEX "review_reports_status_created_at_idx" ON "review_reports"("status", "created_at");
ALTER TABLE "review_reports" ADD CONSTRAINT "review_reports_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "review_reports" ADD CONSTRAINT "review_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
