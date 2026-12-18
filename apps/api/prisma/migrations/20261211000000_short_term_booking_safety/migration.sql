CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "bookings"
  ADD COLUMN "idempotency_key" VARCHAR(64),
  ADD CONSTRAINT "bookings_valid_period_check" CHECK ("start_at" < "end_at"),
  ADD CONSTRAINT "bookings_nonnegative_total_check" CHECK ("total_price" >= 0),
  ADD CONSTRAINT "bookings_no_overlapping_active_periods"
    EXCLUDE USING gist (
      "listing_id" WITH =,
      tstzrange("start_at", "end_at", '[)') WITH &&
    )
    WHERE ("status" IN ('PENDING_PROVIDER', 'CONFIRMED'));

CREATE UNIQUE INDEX "bookings_idempotency_key_key" ON "bookings"("idempotency_key");

ALTER TABLE "blocked_periods"
  ADD CONSTRAINT "blocked_periods_valid_range_check" CHECK ("start_at" < "end_at");
