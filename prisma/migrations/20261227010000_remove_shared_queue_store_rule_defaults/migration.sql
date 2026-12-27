-- Shared-queue stores must keep per-store batch rules unset.
-- Prisma must not reintroduce the legacy 100/1 defaults on new Store rows.
ALTER TABLE "Store"
  ALTER COLUMN "couponBatchSize" DROP DEFAULT,
  ALTER COLUMN "couponWinnersPerBatch" DROP DEFAULT;
