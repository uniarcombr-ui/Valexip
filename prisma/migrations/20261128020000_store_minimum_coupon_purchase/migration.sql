ALTER TABLE "Store"
  ADD COLUMN "minimumPurchaseAmountCents" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Coupon"
  ADD COLUMN "minimumPurchaseAmountCents" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Store"
  ADD CONSTRAINT "Store_minimumPurchaseAmountCents_check"
  CHECK ("minimumPurchaseAmountCents" >= 0);

ALTER TABLE "Coupon"
  ADD CONSTRAINT "Coupon_minimumPurchaseAmountCents_check"
  CHECK ("minimumPurchaseAmountCents" >= 0);
