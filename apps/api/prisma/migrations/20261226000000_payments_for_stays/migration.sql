-- AlterTable
ALTER TABLE "bookings" ADD COLUMN "instant" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "refunds" ADD COLUMN "processed_at" TIMESTAMPTZ(6),
ADD COLUMN "processed_by_id" UUID,
ADD COLUMN "note" TEXT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_processed_by_id_fkey" FOREIGN KEY ("processed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
