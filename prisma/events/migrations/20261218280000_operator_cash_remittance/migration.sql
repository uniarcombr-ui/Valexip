CREATE TYPE "EventOperatorCashRemittanceStatus" AS ENUM ('PENDING', 'PROCESSING', 'CONFIRMED', 'FAILED', 'CANCELLED');

CREATE TABLE "EventOperatorCashRemittance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" "EventOperatorCashRemittanceStatus" NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "externalReference" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'ASAAS',
    "providerPaymentId" TEXT,
    "providerQrCodeId" TEXT,
    "providerStatus" TEXT,
    "pixCopyPaste" TEXT,
    "pixQrCodeBase64" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EventOperatorCashRemittance_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EventOperatorCashRemittance_amountCents_check" CHECK ("amountCents" > 0)
);

CREATE UNIQUE INDEX "EventOperatorCashRemittance_idempotencyKey_key" ON "EventOperatorCashRemittance"("idempotencyKey");
CREATE UNIQUE INDEX "EventOperatorCashRemittance_externalReference_key" ON "EventOperatorCashRemittance"("externalReference");
CREATE UNIQUE INDEX "EventOperatorCashRemittance_providerPaymentId_key" ON "EventOperatorCashRemittance"("providerPaymentId");
CREATE UNIQUE INDEX "EventOperatorCashRemittance_providerQrCodeId_key" ON "EventOperatorCashRemittance"("providerQrCodeId");
CREATE INDEX "EventOperatorCashRemittance_userId_status_createdAt_idx" ON "EventOperatorCashRemittance"("userId", "status", "createdAt");
CREATE INDEX "EventOperatorCashRemittance_status_updatedAt_idx" ON "EventOperatorCashRemittance"("status", "updatedAt");
CREATE UNIQUE INDEX "EventOperatorCashRemittance_one_open_per_user_key"
  ON "EventOperatorCashRemittance"("userId")
  WHERE "status" IN ('PENDING', 'PROCESSING');

ALTER TABLE "EventOperatorCashRemittance"
  ADD CONSTRAINT "EventOperatorCashRemittance_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "EventUser"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
