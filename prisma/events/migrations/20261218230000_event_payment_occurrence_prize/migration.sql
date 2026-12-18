-- Make the occasion prize snapshot the required operational parent of every queue and payment.
-- Existing records are linked through their already-migrated queue; no operational history is recreated.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "EventQueue"
    WHERE "occurrenceId" IS NULL OR "occurrencePrizeId" IS NULL
  ) THEN
    RAISE EXCEPTION 'EVENT_QUEUE_OCCURRENCE_SNAPSHOT_MISSING';
  END IF;
END $$;

ALTER TABLE "EventQueue"
  ALTER COLUMN "occurrenceId" SET NOT NULL,
  ALTER COLUMN "occurrencePrizeId" SET NOT NULL;

ALTER TABLE "EventPayment"
  ADD COLUMN "occurrencePrizeId" TEXT;

UPDATE "EventPayment" payment
SET "occurrencePrizeId" = queue."occurrencePrizeId"
FROM "EventQueue" queue
WHERE queue."id" = payment."queueId"
  AND queue."eventId" = payment."eventId"
  AND queue."occurrenceId" = payment."occurrenceId";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "EventPayment"
    WHERE "occurrencePrizeId" IS NULL
  ) THEN
    RAISE EXCEPTION 'EVENT_PAYMENT_OCCURRENCE_SNAPSHOT_BACKFILL_FAILED';
  END IF;
END $$;

ALTER TABLE "EventPayment"
  ALTER COLUMN "occurrencePrizeId" SET NOT NULL,
  ADD CONSTRAINT "EventPayment_occurrencePrizeId_occurrenceId_fkey"
    FOREIGN KEY ("occurrencePrizeId", "occurrenceId")
    REFERENCES "EventOccurrencePrize"("id", "occurrenceId")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "EventPayment_occurrencePrizeId_status_createdAt_idx"
  ON "EventPayment"("occurrencePrizeId", "status", "createdAt");
