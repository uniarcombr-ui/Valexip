-- Persist the request identity for manual draws so retries return the original result.
ALTER TABLE "EventDrawResult" ADD COLUMN "idempotencyKey" TEXT;
CREATE UNIQUE INDEX "EventDrawResult_idempotencyKey_key" ON "EventDrawResult"("idempotencyKey");
