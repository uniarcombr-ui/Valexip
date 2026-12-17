-- The legacy migration created an empty placeholder global batch with the old
-- hard-coded 100/1 rule. It is not a user-started lot: remove it so the first
-- shared lot snapshots the rule explicitly configured by the Administrator.
WITH empty_global AS (
  SELECT q."id" AS "queueId", q."currentBatchId" AS "batchId"
  FROM "CouponQueueState" q
  WHERE q."id" = 'global'
    AND q."currentBatchId" IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM "Coupon" c WHERE c."batchId" = q."currentBatchId"
    )
),
deleted_batch AS (
  DELETE FROM "CouponBatch" b
  USING empty_global e
  WHERE b."id" = e."batchId"
    AND b."storeId" IS NULL
  RETURNING b."id"
)
UPDATE "CouponQueueState" q
SET
  "currentBatchId" = NULL,
  "currentBatchSequence" = 1,
  "currentBatchCount" = 0,
  "nextBatchSequence" = 1,
  "updatedAt" = NOW()
FROM empty_global e
WHERE q."id" = e."queueId";

-- Also normalize a queue row that was already empty.
UPDATE "CouponQueueState"
SET
  "currentBatchSequence" = 1,
  "currentBatchCount" = 0,
  "nextBatchSequence" = 1,
  "updatedAt" = NOW()
WHERE "id" = 'global'
  AND "currentBatchId" IS NULL;
