ALTER TABLE "listings"
  ADD COLUMN "public_latitude" DECIMAL(10,7),
  ADD COLUMN "public_longitude" DECIMAL(10,7);

CREATE INDEX "listings_public_latitude_public_longitude_idx"
  ON "listings"("public_latitude", "public_longitude");
