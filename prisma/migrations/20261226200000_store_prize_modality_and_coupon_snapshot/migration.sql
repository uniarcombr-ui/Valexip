CREATE TYPE "PrizeModality" AS ENUM ('PIX', 'GOODS');

ALTER TABLE "Store"
  ADD COLUMN "prizePixEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "prizeGoodsEnabled" BOOLEAN NOT NULL DEFAULT FALSE;

-- No legacy coupon records are part of the new platform data model.
-- Each new coupon must snapshot the modality selected by the cashier.
ALTER TABLE "Coupon"
  ADD COLUMN "prizeModality" "PrizeModality" NOT NULL;

-- Store draw mode is no longer a per-store choice. Every store joins the
-- platform-wide queue; batch sizing remains exclusively in global config.
UPDATE "Store"
SET "couponDrawMode" = 'SHARED',
    "couponBatchSize" = NULL,
    "couponWinnersPerBatch" = NULL;

ALTER TABLE "Store"
  ALTER COLUMN "couponDrawMode" SET DEFAULT 'SHARED';
