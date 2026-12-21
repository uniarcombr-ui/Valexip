CREATE TABLE "ProviderWebhookEvent" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerEventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payloadDigest" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  "processingError" TEXT,
  CONSTRAINT "ProviderWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProviderWebhookEvent_provider_providerEventId_key"
  ON "ProviderWebhookEvent"("provider", "providerEventId");
CREATE INDEX "ProviderWebhookEvent_provider_processedAt_receivedAt_idx"
  ON "ProviderWebhookEvent"("provider", "processedAt", "receivedAt");

INSERT INTO "ProviderWebhookEvent"
  ("id", "provider", "providerEventId", "eventType", "payloadDigest", "receivedAt", "processedAt", "processingError")
SELECT
  'legacy_asaas_' || "id", 'ASAAS', "providerEventId", "eventType", "payloadDigest",
  "receivedAt", "processedAt", "processingError"
FROM "AsaasWebhookEvent"
ON CONFLICT ("provider", "providerEventId") DO NOTHING;

DROP TABLE "AsaasWebhookEvent";
