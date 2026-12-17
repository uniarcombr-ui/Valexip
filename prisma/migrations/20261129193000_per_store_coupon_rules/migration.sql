-- Store-specific rules control all future coupon batches for that store.
ALTER TABLE "Store"
  ADD COLUMN "couponBatchSize" INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN "couponWinnersPerBatch" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "couponDrawRuleVersion" INTEGER NOT NULL DEFAULT 1;

-- Existing stores inherit the current global defaults once; future edits are independent.
UPDATE "Store"
SET
  "couponBatchSize" = COALESCE((SELECT "batchSize" FROM "CouponDrawConfig" WHERE "id" = 'global'), 100),
  "couponWinnersPerBatch" = COALESCE((SELECT "winnersPerBatch" FROM "CouponDrawConfig" WHERE "id" = 'global'), 1),
  "couponDrawRuleVersion" = COALESCE((SELECT "version" FROM "CouponDrawConfig" WHERE "id" = 'global'), 1);

ALTER TABLE "Store"
  ADD CONSTRAINT "Store_couponBatchSize_check" CHECK ("couponBatchSize" BETWEEN 1 AND 100000),
  ADD CONSTRAINT "Store_couponWinnersPerBatch_check" CHECK ("couponWinnersPerBatch" BETWEEN 1 AND "couponBatchSize"),
  ADD CONSTRAINT "Store_couponDrawRuleVersion_check" CHECK ("couponDrawRuleVersion" >= 1);
