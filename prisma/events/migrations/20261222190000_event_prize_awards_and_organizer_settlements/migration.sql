CREATE TYPE "EventPrizeAwardStatus" AS ENUM ('PENDING', 'REDEMPTION_REQUESTED', 'PAID', 'DELIVERED', 'EXPIRED');

CREATE TABLE "EventPrizeAward" (
  "id" TEXT NOT NULL,
  "drawResultId" TEXT NOT NULL,
  "couponId" TEXT NOT NULL,
  "occurrenceId" TEXT NOT NULL,
  "occurrencePrizeId" TEXT NOT NULL,
  "status" "EventPrizeAwardStatus" NOT NULL DEFAULT 'PENDING',
  "drawnAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "redeemedAt" TIMESTAMP(3),
  "recipientName" TEXT,
  "confirmedByAdminId" TEXT,
  "payoutRequestedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventPrizeAward_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventOrganizerSettlement" (
  "id" TEXT NOT NULL,
  "occurrenceId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "recipientName" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "confirmedByAdminId" TEXT NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventOrganizerSettlement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EventPrizeAward_couponId_key" ON "EventPrizeAward"("couponId");
CREATE INDEX "EventPrizeAward_status_expiresAt_idx" ON "EventPrizeAward"("status", "expiresAt");
CREATE INDEX "EventPrizeAward_occurrenceId_status_createdAt_idx" ON "EventPrizeAward"("occurrenceId", "status", "createdAt");
CREATE INDEX "EventPrizeAward_occurrencePrizeId_status_createdAt_idx" ON "EventPrizeAward"("occurrencePrizeId", "status", "createdAt");
CREATE INDEX "EventPrizeAward_drawResultId_idx" ON "EventPrizeAward"("drawResultId");
CREATE UNIQUE INDEX "EventOrganizerSettlement_occurrenceId_key" ON "EventOrganizerSettlement"("occurrenceId");
CREATE UNIQUE INDEX "EventOrganizerSettlement_idempotencyKey_key" ON "EventOrganizerSettlement"("idempotencyKey");
CREATE INDEX "EventOrganizerSettlement_confirmedByAdminId_paidAt_idx" ON "EventOrganizerSettlement"("confirmedByAdminId", "paidAt");

ALTER TABLE "EventPrizeAward" ADD CONSTRAINT "EventPrizeAward_drawResultId_fkey" FOREIGN KEY ("drawResultId") REFERENCES "EventDrawResult"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventPrizeAward" ADD CONSTRAINT "EventPrizeAward_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "EventCoupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventPrizeAward" ADD CONSTRAINT "EventPrizeAward_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventPrizeAward" ADD CONSTRAINT "EventPrizeAward_occurrencePrizeId_fkey" FOREIGN KEY ("occurrencePrizeId") REFERENCES "EventOccurrencePrize"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventPrizeAward" ADD CONSTRAINT "EventPrizeAward_confirmedByAdminId_fkey" FOREIGN KEY ("confirmedByAdminId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventOrganizerSettlement" ADD CONSTRAINT "EventOrganizerSettlement_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventOrganizerSettlement" ADD CONSTRAINT "EventOrganizerSettlement_confirmedByAdminId_fkey" FOREIGN KEY ("confirmedByAdminId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
