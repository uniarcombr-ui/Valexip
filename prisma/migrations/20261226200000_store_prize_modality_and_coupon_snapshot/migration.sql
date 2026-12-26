CREATE TYPE "PrizeModality" AS ENUM ('PIX', 'GOODS');

ALTER TABLE "Store"
  ADD COLUMN "prizePixEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "prizeGoodsEnabled" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE "Coupon"
  ADD COLUMN "prizeModality" "PrizeModality";

-- This platform is being created from scratch. Do not infer a prize modality
-- from the cashier, store user, old UI text, or participation payment method.
-- Existing rows, if any in a development database, must be explicitly reviewed
-- before making this column mandatory.
