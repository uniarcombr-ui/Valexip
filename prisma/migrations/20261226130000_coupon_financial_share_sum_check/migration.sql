-- New coupons must persist a complete, non-negative 40/40/20 allocation.
-- Legacy rows with all three shares at zero remain readable and are not rewritten.
ALTER TABLE "Coupon"
  ADD CONSTRAINT "Coupon_financial_shares_sum_check"
  CHECK (
    ("prizeShareCents" = 0 AND "platformFeeCents" = 0 AND "storeShareCents" = 0)
    OR ("prizeShareCents"::BIGINT + "platformFeeCents"::BIGINT + "storeShareCents"::BIGINT = "purchaseAmountCents"::BIGINT)
  );
