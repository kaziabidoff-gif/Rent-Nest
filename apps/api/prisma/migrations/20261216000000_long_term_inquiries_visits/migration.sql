ALTER TYPE "VisitStatus" ADD VALUE 'RESCHEDULE_REQUESTED';
ALTER TYPE "VisitStatus" ADD VALUE 'RESCHEDULE_PROPOSED';
ALTER TYPE "VisitStatus" ADD VALUE 'CANCELLATION_REQUESTED';

ALTER TABLE "property_visits"
  ADD COLUMN "request_key" VARCHAR(40),
  ADD COLUMN "proposed_at" TIMESTAMPTZ(6),
  ADD COLUMN "proposal_previous_status" "VisitStatus",
  ADD COLUMN "cancellation_previous_status" "VisitStatus";

CREATE UNIQUE INDEX "property_visits_request_key_key" ON "property_visits"("request_key");

CREATE TABLE "property_visit_events" (
  "id" UUID NOT NULL,
  "visit_id" UUID NOT NULL,
  "actor_id" UUID NOT NULL,
  "from_status" VARCHAR(40),
  "to_status" VARCHAR(40) NOT NULL,
  "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
  "proposed_at" TIMESTAMPTZ(6),
  "message" VARCHAR(1000),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "property_visit_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "property_visit_events_visit_id_created_at_idx"
  ON "property_visit_events"("visit_id", "created_at");

ALTER TABLE "property_visit_events"
  ADD CONSTRAINT "property_visit_events_visit_id_fkey"
    FOREIGN KEY ("visit_id") REFERENCES "property_visits"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "property_visit_events_actor_id_fkey"
    FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
