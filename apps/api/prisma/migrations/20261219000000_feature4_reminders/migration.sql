-- CreateEnum
CREATE TYPE "ReminderType" AS ENUM ('VISIT', 'BOOKING', 'RENT_DUE', 'CUSTOM');

-- CreateTable
CREATE TABLE "reminders" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reminder_type" "ReminderType" NOT NULL DEFAULT 'CUSTOM',
    "title" VARCHAR(120) NOT NULL,
    "notes" VARCHAR(500),
    "remind_at" TIMESTAMPTZ(6) NOT NULL,
    "email_enabled" BOOLEAN NOT NULL DEFAULT false,
    "notified_at" TIMESTAMPTZ(6),
    "emailed_at" TIMESTAMPTZ(6),
    "email_attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reminders_user_id_remind_at_idx" ON "reminders"("user_id", "remind_at");

-- CreateIndex
CREATE INDEX "reminders_notified_at_remind_at_idx" ON "reminders"("notified_at", "remind_at");

