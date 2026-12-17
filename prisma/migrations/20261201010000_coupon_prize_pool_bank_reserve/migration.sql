ALTER TABLE "CouponBatch"
  ADD COLUMN "totalCommissionCents" BIGINT,
  ADD COLUMN "prizePoolCents" BIGINT,
  ADD COLUMN "platformShareCents" BIGINT,
  ADD COLUMN "bankReservedCents" BIGINT,
  ADD COLUMN "prizePerWinnerCents" INTEGER,
  ADD COLUMN "prizeRuleVersion" INTEGER;

-- Preserve the amount already promised to historical winners. These batches
-- predate the reserved-bank rule and are tagged as legacy (version 0).
UPDATE "CouponBatch"
SET "prizePerWinnerCents" = "averagePurchaseAmountCents",
    "prizeRuleVersion" = 0
WHERE "status" = 'DRAWN'
  AND "averagePurchaseAmountCents" IS NOT NULL;

ALTER TABLE "CouponBatch"
  DROP COLUMN "averagePurchaseAmountCents",
  DROP COLUMN "totalPurchaseAmountCents";

ALTER TABLE "CouponBatch"
  ADD CONSTRAINT "CouponBatch_prizePerWinnerCents_check"
    CHECK ("prizePerWinnerCents" IS NULL OR "prizePerWinnerCents" > 0),
  ADD CONSTRAINT "CouponBatch_prizeRuleVersion_check"
    CHECK ("prizeRuleVersion" IS NULL OR "prizeRuleVersion" >= 0);
