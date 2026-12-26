-- Persist the approved fixed distribution for every newly issued store coupon.
ALTER TABLE "Store"
  ALTER COLUMN "commissionRateBasisPoints" SET DEFAULT 4000;

ALTER TABLE "Coupon"
  ADD COLUMN "prizeShareCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "storeShareCents" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "CouponBatch"
  ADD COLUMN "storeShareCents" BIGINT;

ALTER TABLE "Coupon"
  ADD CONSTRAINT "Coupon_financial_shares_nonnegative_check"
  CHECK ("platformFeeCents" >= 0 AND "prizeShareCents" >= 0 AND "storeShareCents" >= 0);

ALTER TABLE "CouponBatch"
  ADD CONSTRAINT "CouponBatch_store_share_nonnegative_check"
  CHECK ("storeShareCents" IS NULL OR "storeShareCents" >= 0);
