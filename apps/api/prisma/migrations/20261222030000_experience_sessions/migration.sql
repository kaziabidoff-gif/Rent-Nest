-- Shared seats: guests who booked separately join the same session of an experience.
CREATE TABLE "experience_sessions" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "start_at" TIMESTAMPTZ(6) NOT NULL,
    "end_at" TIMESTAMPTZ(6) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "seats_taken" INTEGER NOT NULL DEFAULT 0,
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "experience_sessions_pkey" PRIMARY KEY ("id"),
    -- The last line of defence against overselling, whatever the code does.
    CONSTRAINT "experience_sessions_seats_check" CHECK ("seats_taken" >= 0 AND "seats_taken" <= "capacity"),
    CONSTRAINT "experience_sessions_period_check" CHECK ("end_at" > "start_at")
);

CREATE UNIQUE INDEX "experience_sessions_listing_id_start_at_key" ON "experience_sessions"("listing_id", "start_at");

ALTER TABLE "experience_sessions" ADD CONSTRAINT "experience_sessions_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "bookings" ADD COLUMN "session_id" UUID;
CREATE INDEX "bookings_session_id_status_idx" ON "bookings"("session_id", "status");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "experience_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Whole-place bookings still exclude each other, now also while one waits for payment. Seat bookings share a time.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_no_overlapping_active_periods";
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_no_overlapping_active_periods"
    EXCLUDE USING gist (
      "listing_id" WITH =,
      tstzrange("start_at", "end_at", '[)') WITH &&
    )
    WHERE ("status" IN ('PENDING_PROVIDER', 'AWAITING_PAYMENT', 'CONFIRMED') AND "session_id" IS NULL);
