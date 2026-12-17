-- Separate coupon draw groups by store while preserving legacy global batches and queue.
ALTER TABLE "CouponBatch"
  DROP CONSTRAINT IF EXISTS "CouponBatch_sequenceNumber_key";
DROP INDEX IF EXISTS "CouponBatch_sequenceNumber_key";

ALTER TABLE "CouponBatch"
  ADD COLUMN "storeId" TEXT,
  ADD COLUMN "totalPurchaseAmountCents" BIGINT,
  ADD COLUMN "averagePurchaseAmountCents" INTEGER;

CREATE UNIQUE INDEX "CouponBatch_storeId_sequenceNumber_key"
  ON "CouponBatch"("storeId", "sequenceNumber");
CREATE INDEX "CouponBatch_storeId_status_sequenceNumber_idx"
  ON "CouponBatch"("storeId", "status", "sequenceNumber");

ALTER TABLE "CouponBatch"
  ADD CONSTRAINT "CouponBatch_storeId_fkey"
  FOREIGN KEY ("storeId") REFERENCES "Store"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CouponQueueState"
  ADD COLUMN "storeId" TEXT;

CREATE UNIQUE INDEX "CouponQueueState_storeId_key"
  ON "CouponQueueState"("storeId");

ALTER TABLE "CouponQueueState"
  ADD CONSTRAINT "CouponQueueState_storeId_fkey"
  FOREIGN KEY ("storeId") REFERENCES "Store"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing rows keep storeId NULL and remain historical global data.
-- New per-store queues are created lazily by the first valid coupon issuance.
