-- The price breakdown a booking was agreed at. Bookings made earlier keep their total and have no lines.
CREATE TABLE "booking_lines" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "quantity" DECIMAL(12,4) NOT NULL,
    "unit_amount" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "booking_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "booking_lines_booking_id_position_key" ON "booking_lines"("booking_id", "position");

ALTER TABLE "booking_lines" ADD CONSTRAINT "booking_lines_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
