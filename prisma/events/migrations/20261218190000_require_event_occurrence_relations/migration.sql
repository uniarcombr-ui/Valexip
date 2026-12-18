-- Every operational record must belong to exactly one occurrence.
ALTER TABLE "EventOccurrence" ADD CONSTRAINT "EventOccurrence_id_eventId_key" UNIQUE ("id", "eventId");
ALTER TABLE "EventQueue" ALTER COLUMN "occurrenceId" SET NOT NULL, ALTER COLUMN "occurrencePrizeId" SET NOT NULL;
ALTER TABLE "EventCoupon" ALTER COLUMN "occurrenceId" SET NOT NULL;
ALTER TABLE "EventPayment" ALTER COLUMN "occurrenceId" SET NOT NULL;
ALTER TABLE "EventQueue" DROP CONSTRAINT "EventQueue_occurrenceId_fkey";
ALTER TABLE "EventQueue" ADD CONSTRAINT "EventQueue_occurrenceId_eventId_fkey" FOREIGN KEY ("occurrenceId", "eventId") REFERENCES "EventOccurrence"("id", "eventId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventCoupon" DROP CONSTRAINT "EventCoupon_occurrenceId_fkey";
ALTER TABLE "EventCoupon" ADD CONSTRAINT "EventCoupon_occurrenceId_eventId_fkey" FOREIGN KEY ("occurrenceId", "eventId") REFERENCES "EventOccurrence"("id", "eventId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventPayment" DROP CONSTRAINT "EventPayment_occurrenceId_fkey";
ALTER TABLE "EventPayment" ADD CONSTRAINT "EventPayment_occurrenceId_eventId_fkey" FOREIGN KEY ("occurrenceId", "eventId") REFERENCES "EventOccurrence"("id", "eventId") ON DELETE RESTRICT ON UPDATE CASCADE;
