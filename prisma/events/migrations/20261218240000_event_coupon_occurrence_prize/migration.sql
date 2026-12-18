-- Bind every coupon directly to its immutable occasion-prize snapshot.
-- Backfill through the existing queue; fail closed rather than guessing a relationship.

ALTER TABLE "EventCoupon" ADD COLUMN "occurrencePrizeId" TEXT;

UPDATE "EventCoupon" coupon
SET "occurrencePrizeId" = queue."occurrencePrizeId"
FROM "EventQueue" queue
WHERE queue."id" = coupon."queueId"
  AND queue."eventId" = coupon."eventId"
  AND queue."occurrenceId" = coupon."occurrenceId"
  AND queue."prizeId" = coupon."prizeId";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "EventCoupon"
    WHERE "occurrencePrizeId" IS NULL
  ) THEN
    RAISE EXCEPTION 'EVENT_COUPON_OCCURRENCE_SNAPSHOT_BACKFILL_FAILED';
  END IF;
END $$;

ALTER TABLE "EventCoupon"
  ALTER COLUMN "occurrencePrizeId" SET NOT NULL,
  ADD CONSTRAINT "EventCoupon_occurrencePrizeId_occurrenceId_fkey"
    FOREIGN KEY ("occurrencePrizeId", "occurrenceId")
    REFERENCES "EventOccurrencePrize"("id", "occurrenceId")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "EventCoupon_occurrencePrizeId_status_createdAt_idx"
  ON "EventCoupon"("occurrencePrizeId", "status", "createdAt");
