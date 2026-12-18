-- AlterTable
ALTER TABLE "provider_profiles" ADD COLUMN     "area" VARCHAR(100),
ADD COLUMN     "bio" VARCHAR(600),
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "hosting_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "reviewed_at" TIMESTAMPTZ(6),
ADD COLUMN     "submitted_at" TIMESTAMPTZ(6);
