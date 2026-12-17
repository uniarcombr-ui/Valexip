-- Every new batch must receive an explicit, validated rule snapshot.
-- Historical batches keep the values already stored in their rows.
ALTER TABLE "CouponBatch"
  ALTER COLUMN "batchSize" DROP DEFAULT,
  ALTER COLUMN "winnersPerBatch" DROP DEFAULT;
