CREATE TYPE "PrizeModality" AS ENUM ('PIX', 'GOODS');

ALTER TABLE "Store"
  ADD COLUMN "prizePixEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "prizeGoodsEnabled" BOOLEAN NOT NULL DEFAULT FALSE;

-- No legacy coupon records are part of the new platform data model.
-- Each new coupon must snapshot the modality selected by the cashier.
ALTER TABLE "Coupon"
  ADD COLUMN "prizeModality" "PrizeModality" NOT NULL;
