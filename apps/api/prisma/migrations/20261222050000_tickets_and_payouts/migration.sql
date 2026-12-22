-- Ticket codes, check-ins and what hosts are owed.
-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "checked_in_at" TIMESTAMPTZ(6),
ADD COLUMN     "commission_rate" DECIMAL(5,2),
ADD COLUMN     "payout_id" UUID,
ADD COLUMN     "ticket_code" VARCHAR(12);

-- CreateTable
CREATE TABLE "payouts" (
    "id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'BDT',
    "simulated" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payouts_provider_id_created_at_idx" ON "payouts"("provider_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_ticket_code_key" ON "bookings"("ticket_code");

-- CreateIndex
CREATE INDEX "bookings_payout_id_idx" ON "bookings"("payout_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "provider_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

