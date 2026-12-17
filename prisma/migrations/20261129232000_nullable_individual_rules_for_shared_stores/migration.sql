ALTER TABLE "Store"
  ALTER COLUMN "couponBatchSize" DROP NOT NULL,
  ALTER COLUMN "couponWinnersPerBatch" DROP NOT NULL;

ALTER TABLE "Store"
  ADD CONSTRAINT "Store_coupon_draw_mode_rules_check"
  CHECK (
    (
      "couponDrawMode" = 'INDIVIDUAL'
      AND "couponBatchSize" IS NOT NULL
      AND "couponWinnersPerBatch" IS NOT NULL
      AND "couponBatchSize" BETWEEN 1 AND 100000
      AND "couponWinnersPerBatch" BETWEEN 1 AND "couponBatchSize"
    )
    OR (
      "couponDrawMode" = 'SHARED'
      AND "couponBatchSize" IS NULL
      AND "couponWinnersPerBatch" IS NULL
    )
  );
