-- CreateEnum
CREATE TYPE "MessageType" AS ENUM ('TEXT', 'PHOTO', 'AUTOMATIC');

-- CreateEnum
CREATE TYPE "ConversationReportStatus" AS ENUM ('OPEN', 'CLOSED');

-- AlterEnum
ALTER TYPE "AiFeatureType" ADD VALUE 'CHAT_REPLY';

-- AlterTable
ALTER TABLE "inquiry_messages" ADD COLUMN     "client_key" VARCHAR(64),
ADD COLUMN     "conversation_id" UUID,
ADD COLUMN     "event_at" TIMESTAMPTZ(6),
ADD COLUMN     "event_key" VARCHAR(80),
ADD COLUMN     "photo_key" TEXT,
ADD COLUMN     "type" "MessageType" NOT NULL DEFAULT 'TEXT',
ALTER COLUMN "inquiry_id" DROP NOT NULL,
ALTER COLUMN "sender_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "host_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_message_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "guest_read_at" TIMESTAMPTZ(6),
    "host_read_at" TIMESTAMPTZ(6),
    "guest_unread_since" TIMESTAMPTZ(6),
    "host_unread_since" TIMESTAMPTZ(6),
    "guest_emailed_at" TIMESTAMPTZ(6),
    "host_emailed_at" TIMESTAMPTZ(6),

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_shares" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "requested_phone" VARCHAR(32) NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answered_by_id" UUID,
    "answered_phone" VARCHAR(32),
    "answered_at" TIMESTAMPTZ(6),
    "accepted" BOOLEAN,

    CONSTRAINT "contact_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_reports" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "ConversationReportStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),

    CONSTRAINT "conversation_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_blocks" (
    "blocker_id" UUID NOT NULL,
    "blocked_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("blocker_id","blocked_id")
);

-- CreateTable
CREATE TABLE "safety_flags" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "place" VARCHAR(40) NOT NULL,
    "hidden" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "misconduct" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "safety_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_replies" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "text" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_replies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conversations_guest_id_last_message_at_idx" ON "conversations"("guest_id", "last_message_at");

-- CreateIndex
CREATE INDEX "conversations_host_id_last_message_at_idx" ON "conversations"("host_id", "last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_guest_id_listing_id_key" ON "conversations"("guest_id", "listing_id");

-- CreateIndex
CREATE INDEX "contact_shares_conversation_id_requested_at_idx" ON "contact_shares"("conversation_id", "requested_at");

-- CreateIndex
CREATE INDEX "conversation_reports_status_created_at_idx" ON "conversation_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "conversation_reports_conversation_id_idx" ON "conversation_reports"("conversation_id");

-- CreateIndex
CREATE INDEX "user_blocks_blocked_id_idx" ON "user_blocks"("blocked_id");

-- CreateIndex
CREATE INDEX "safety_flags_created_at_idx" ON "safety_flags"("created_at");

-- CreateIndex
CREATE INDEX "safety_flags_user_id_created_at_idx" ON "safety_flags"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "saved_replies_user_id_created_at_idx" ON "saved_replies"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "inquiry_messages_event_key_key" ON "inquiry_messages"("event_key");

-- CreateIndex
CREATE INDEX "inquiry_messages_conversation_id_created_at_idx" ON "inquiry_messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "inquiry_messages_sender_id_created_at_idx" ON "inquiry_messages"("sender_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "inquiry_messages_sender_id_client_key_key" ON "inquiry_messages"("sender_id", "client_key");

-- Move the existing inquiry messages into conversations. Nothing is copied elsewhere or deleted.

-- An inquiry whose first question has no message row gets one, so the chat shows it too.
INSERT INTO "inquiry_messages" ("id", "inquiry_id", "sender_id", "message", "created_at")
SELECT gen_random_uuid(), i."id", i."customer_id", i."message", i."created_at"
FROM "rental_inquiries" i
WHERE NOT EXISTS (
    SELECT 1 FROM "inquiry_messages" m
    WHERE m."inquiry_id" = i."id" AND m."sender_id" = i."customer_id" AND m."message" = i."message"
);

-- One conversation per guest and listing, marked as read so nobody is emailed about old messages.
INSERT INTO "conversations"
    ("id", "listing_id", "guest_id", "host_id", "created_at", "last_message_at", "guest_read_at", "host_read_at")
SELECT gen_random_uuid(), i."listing_id", i."customer_id", p."user_id",
    MIN(i."created_at"), MAX(m."created_at"), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "rental_inquiries" i
JOIN "listings" l ON l."id" = i."listing_id"
JOIN "provider_profiles" p ON p."id" = l."provider_id"
JOIN "inquiry_messages" m ON m."inquiry_id" = i."id"
GROUP BY i."listing_id", i."customer_id", p."user_id";

UPDATE "inquiry_messages" m
SET "conversation_id" = c."id"
FROM "rental_inquiries" i
JOIN "conversations" c ON c."guest_id" = i."customer_id" AND c."listing_id" = i."listing_id"
WHERE m."inquiry_id" = i."id";

ALTER TABLE "inquiry_messages" ALTER COLUMN "conversation_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiry_messages" ADD CONSTRAINT "inquiry_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_shares" ADD CONSTRAINT "contact_shares_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_reports" ADD CONSTRAINT "conversation_reports_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_reports" ADD CONSTRAINT "conversation_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_flags" ADD CONSTRAINT "safety_flags_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_replies" ADD CONSTRAINT "saved_replies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

