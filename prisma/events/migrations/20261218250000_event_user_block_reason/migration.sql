-- Preserve existing blocked accounts as administrative blocks.
-- Only blocks explicitly caused by unsettled cash may be cleared by settlement.

CREATE TYPE "EventUserBlockReason" AS ENUM ('ADMINISTRATIVE', 'CASH_SETTLEMENT_PENDING');

ALTER TABLE "EventUser" ADD COLUMN "blockReason" "EventUserBlockReason";

UPDATE "EventUser"
SET "blockReason" = 'ADMINISTRATIVE'
WHERE "status" = 'BLOCKED';
