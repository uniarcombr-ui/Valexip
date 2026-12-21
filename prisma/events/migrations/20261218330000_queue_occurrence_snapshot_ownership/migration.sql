-- EventQueue is an operational child of EventOccurrencePrize, never of the reusable EventPrize template.
-- Coupons and payments keep an optional reference to the reusable template for reporting,
-- while their queue foreign keys bind them to the exact occurrence, prize snapshot and origin.

ALTER TABLE "EventCoupon"
  DROP CONSTRAINT "EventCoupon_queue_origin_fkey";

ALTER TABLE "EventPayment"
  DROP CONSTRAINT "EventPayment_queue_origin_fkey";

ALTER TABLE "EventQueue"
  DROP CONSTRAINT "EventQueue_prizeId_eventId_fkey",
  DROP CONSTRAINT "EventQueue_id_eventId_prizeId_queueOrigin_key";

DROP INDEX IF EXISTS "EventQueue_prizeId_eventId_idx";

ALTER TABLE "EventQueue"
  DROP COLUMN "prizeId",
  ADD CONSTRAINT "EventQueue_id_eventId_occurrenceId_occurrencePrizeId_queueOrigin_key"
    UNIQUE ("id", "eventId", "occurrenceId", "occurrencePrizeId", "queueOrigin");

ALTER TABLE "EventCoupon"
  ALTER COLUMN "prizeId" DROP NOT NULL,
  ADD CONSTRAINT "EventCoupon_queue_occurrence_origin_fkey"
    FOREIGN KEY ("queueId", "eventId", "occurrenceId", "occurrencePrizeId", "origin")
    REFERENCES "EventQueue" ("id", "eventId", "occurrenceId", "occurrencePrizeId", "queueOrigin")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EventPayment"
  ALTER COLUMN "prizeId" DROP NOT NULL,
  ADD CONSTRAINT "EventPayment_prizeId_eventId_fkey"
    FOREIGN KEY ("prizeId", "eventId")
    REFERENCES "EventPrize" ("id", "eventId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "EventPayment_queue_occurrence_origin_fkey"
    FOREIGN KEY ("queueId", "eventId", "occurrenceId", "occurrencePrizeId", "queueOrigin")
    REFERENCES "EventQueue" ("id", "eventId", "occurrenceId", "occurrencePrizeId", "queueOrigin")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "EventQueue_occurrenceId_queueOrigin_status_idx"
  ON "EventQueue" ("occurrenceId", "queueOrigin", "status");
