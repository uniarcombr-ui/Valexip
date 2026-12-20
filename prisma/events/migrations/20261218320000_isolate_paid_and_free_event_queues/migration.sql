-- A prize snapshot may own one FREE queue and one PAID queue.
-- Refuse ambiguous legacy operational data instead of silently moving or duplicating draws.
ALTER TABLE "EventQueue" ADD COLUMN "queueOrigin" "EventCouponOrigin";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "EventQueue" q
    WHERE q."participationMode" = 'PAID_AND_FREE'
      AND (
        EXISTS (SELECT 1 FROM "EventGroup" g WHERE g."queueId" = q."id")
        OR EXISTS (SELECT 1 FROM "EventCoupon" c WHERE c."queueId" = q."id")
        OR EXISTS (SELECT 1 FROM "EventPayment" p WHERE p."queueId" = q."id")
      )
  ) THEN
    RAISE EXCEPTION 'Cannot split PAID_AND_FREE queues with existing groups, coupons, or payments; reconcile the disposable database before migrating.';
  END IF;
END $$;

UPDATE "EventQueue"
SET "queueOrigin" = CASE
  WHEN "participationMode" = 'FREE_ONLY' THEN 'FREE'::"EventCouponOrigin"
  ELSE 'PAID'::"EventCouponOrigin"
END;

-- A mixed snapshot becomes two independent queues. The original queue is FREE;
-- the clone is PAID. No group or coupon data is copied because the guard above
-- guarantees there is no operational history to split ambiguously.
INSERT INTO "EventQueue" (
  "id", "eventId", "prizeId", "occurrenceId", "occurrencePrizeId",
  "status", "participationMode", "queueOrigin", "paidPriceCents",
  "targetGroupSize", "winnersPerGroup", "ruleVersion",
  "nextGroupSequence", "createdAt", "updatedAt"
)
SELECT
  'queue_paid_' || md5(q."id"),
  q."eventId", q."prizeId", q."occurrenceId", q."occurrencePrizeId",
  q."status", q."participationMode", 'PAID'::"EventCouponOrigin", q."paidPriceCents",
  q."targetGroupSize", q."winnersPerGroup", q."ruleVersion",
  q."nextGroupSequence", q."createdAt", q."updatedAt"
FROM "EventQueue" q
WHERE q."participationMode" = 'PAID_AND_FREE';

UPDATE "EventQueue"
SET "queueOrigin" = 'FREE'
WHERE "participationMode" = 'PAID_AND_FREE';

ALTER TABLE "EventQueue" ALTER COLUMN "queueOrigin" SET NOT NULL;

ALTER TABLE "EventQueue" DROP CONSTRAINT "EventQueue_values_check";
ALTER TABLE "EventQueue"
  ADD CONSTRAINT "EventQueue_values_check" CHECK (
    "targetGroupSize" > 0
    AND "winnersPerGroup" > 0
    AND "winnersPerGroup" <= "targetGroupSize"
    AND "nextGroupSequence" > 0
    AND ("paidPriceCents" IS NULL OR "paidPriceCents" >= 100)
    AND (
      ("queueOrigin" = 'FREE' AND "participationMode" IN ('FREE_ONLY', 'PAID_AND_FREE') AND "paidPriceCents" IS NULL)
      OR ("queueOrigin" = 'PAID' AND "participationMode" IN ('PAID_ONLY', 'PAID_AND_FREE') AND "paidPriceCents" IS NOT NULL)
    )
  );


ALTER TABLE "EventCoupon"
  DROP CONSTRAINT "EventCoupon_queueId_eventId_prizeId_fkey";
ALTER TABLE "EventPayment"
  DROP CONSTRAINT "EventPayment_queueId_eventId_prizeId_fkey";

ALTER TABLE "EventPayment"
  ADD COLUMN "queueOrigin" "EventCouponOrigin" NOT NULL DEFAULT 'PAID';

DROP INDEX IF EXISTS "EventQueue_occurrencePrizeId_occurrenceId_key";

ALTER TABLE "EventQueue"
  DROP CONSTRAINT IF EXISTS "EventQueue_occurrencePrizeId_occurrenceId_key",
  DROP CONSTRAINT IF EXISTS "EventQueue_id_eventId_prizeId_key",
  ADD CONSTRAINT "EventQueue_id_eventId_prizeId_queueOrigin_key"
    UNIQUE ("id", "eventId", "prizeId", "queueOrigin"),
  ADD CONSTRAINT "EventQueue_occurrencePrizeId_occurrenceId_queueOrigin_key"
    UNIQUE ("occurrencePrizeId", "occurrenceId", "queueOrigin"),
  ADD CONSTRAINT "EventQueue_origin_price_check"
    CHECK (
      ("queueOrigin" = 'FREE' AND "participationMode" IN ('FREE_ONLY', 'PAID_AND_FREE') AND "paidPriceCents" IS NULL)
      OR ("queueOrigin" = 'PAID' AND "participationMode" IN ('PAID_ONLY', 'PAID_AND_FREE') AND "paidPriceCents" IS NOT NULL AND "paidPriceCents" >= 100)
    );

ALTER TABLE "EventCoupon"
  ADD CONSTRAINT "EventCoupon_queue_origin_fkey"
    FOREIGN KEY ("queueId", "eventId", "prizeId", "origin")
    REFERENCES "EventQueue" ("id", "eventId", "prizeId", "queueOrigin")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EventPayment"
  ADD CONSTRAINT "EventPayment_queue_origin_fkey"
    FOREIGN KEY ("queueId", "eventId", "prizeId", "queueOrigin")
    REFERENCES "EventQueue" ("id", "eventId", "prizeId", "queueOrigin")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "EventPayment_paid_queue_only_check"
    CHECK ("queueOrigin" = 'PAID');

CREATE INDEX "EventQueue_occurrenceId_queueOrigin_status_idx"
  ON "EventQueue" ("occurrenceId", "queueOrigin", "status");
