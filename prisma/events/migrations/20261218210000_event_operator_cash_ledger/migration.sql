CREATE TYPE "EventOperatorLedgerEntryType" AS ENUM ('CASH_RECEIPT_DEBT', 'CASH_SETTLEMENT');

CREATE TABLE "EventOperatorLedgerEntry" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "eventId" TEXT,
  "occurrenceId" TEXT,
  "couponId" TEXT,
  "entryType" "EventOperatorLedgerEntryType" NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "reference" TEXT,
  "notes" TEXT,
  "confirmedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventOperatorLedgerEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventOperatorLedgerEntry_amountCents_check" CHECK ("amountCents" > 0),
  CONSTRAINT "EventOperatorLedgerEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOperatorLedgerEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOperatorLedgerEntry_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOperatorLedgerEntry_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "EventCoupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOperatorLedgerEntry_confirmedByUserId_fkey" FOREIGN KEY ("confirmedByUserId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "EventOperatorLedgerEntry_idempotencyKey_key" ON "EventOperatorLedgerEntry"("idempotencyKey");
CREATE INDEX "EventOperatorLedgerEntry_userId_createdAt_idx" ON "EventOperatorLedgerEntry"("userId", "createdAt");
CREATE INDEX "EventOperatorLedgerEntry_eventId_userId_createdAt_idx" ON "EventOperatorLedgerEntry"("eventId", "userId", "createdAt");
CREATE INDEX "EventOperatorLedgerEntry_occurrenceId_createdAt_idx" ON "EventOperatorLedgerEntry"("occurrenceId", "createdAt");
CREATE INDEX "EventOperatorLedgerEntry_couponId_idx" ON "EventOperatorLedgerEntry"("couponId");
CREATE INDEX "EventOperatorLedgerEntry_entryType_createdAt_idx" ON "EventOperatorLedgerEntry"("entryType", "createdAt");
