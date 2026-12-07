ALTER TABLE "payments"
ADD CONSTRAINT "payments_exactly_one_parent_check"
CHECK (
  ("booking_id" IS NOT NULL AND "rental_agreement_id" IS NULL)
  OR
  ("booking_id" IS NULL AND "rental_agreement_id" IS NOT NULL)
);
