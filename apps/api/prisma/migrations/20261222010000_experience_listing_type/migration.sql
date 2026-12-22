-- On its own: PostgreSQL cannot use a new enum value in the transaction that adds it.
ALTER TYPE "ListingType" ADD VALUE 'EXPERIENCE';
