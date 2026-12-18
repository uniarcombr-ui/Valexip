
-- Reusable event templates and isolated operational occurrences.
-- Existing records are mapped into one initial occurrence per event; no history is deleted.
CREATE TABLE "EventOccurrence" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "status" "EventStatus" NOT NULL DEFAULT 'PAUSED',
  "mode" "EventMode" NOT NULL DEFAULT 'FREE',
  "createdById" TEXT,
  "openedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventOccurrence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventOccurrence_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOccurrence_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOccurrence_dates_check" CHECK ("endsAt" IS NULL OR "startsAt" IS NULL OR "endsAt" > "startsAt")
);

CREATE TABLE "EventOccurrencePrize" (
  "id" TEXT NOT NULL,
  "occurrenceId" TEXT NOT NULL,
  "sourcePrizeId" TEXT,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "imageUrl" TEXT,
  "prizeType" TEXT NOT NULL,
  "fundingSource" "EventPrizeFundingSource" NOT NULL DEFAULT 'REGISTERED',
  "declaredValueCents" INTEGER,
  "redemptionInstructions" TEXT,
  "status" "EventStatus" NOT NULL DEFAULT 'ACTIVE',
  "participationMode" "EventParticipationMode" NOT NULL DEFAULT 'PAID_ONLY',
  "paidPriceCents" INTEGER,
  "targetGroupSize" INTEGER NOT NULL DEFAULT 250,
  "winnersPerGroup" INTEGER NOT NULL DEFAULT 1,
  "ruleVersion" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventOccurrencePrize_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventOccurrencePrize_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOccurrencePrize_sourcePrizeId_fkey" FOREIGN KEY ("sourcePrizeId") REFERENCES "EventPrize"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOccurrencePrize_values_check" CHECK (
    "targetGroupSize" > 0 AND "winnersPerGroup" > 0 AND "winnersPerGroup" <= "targetGroupSize"
    AND ("declaredValueCents" IS NULL OR "declaredValueCents" >= 0)
    AND ("paidPriceCents" IS NULL OR "paidPriceCents" >= 100)
    AND ("participationMode" <> 'PAID_ONLY' OR "paidPriceCents" IS NOT NULL)
    AND ("participationMode" <> 'PAID_AND_FREE' OR "paidPriceCents" IS NOT NULL)
  ),
  CONSTRAINT "EventOccurrencePrize_id_occurrenceId_key" UNIQUE ("id", "occurrenceId")
);

INSERT INTO "EventOccurrence" (
  "id", "eventId", "name", "description", "startsAt", "endsAt", "status", "mode",
  "createdById", "openedAt", "closedAt", "createdAt", "updatedAt"
)
SELECT
  'occ_' || e."id", e."id", e."name", e."description", e."startsAt", e."endsAt",
  e."status", e."mode", e."createdById",
  CASE WHEN e."status" = 'ACTIVE' THEN e."createdAt" ELSE NULL END,
  CASE WHEN e."status" IN ('CLOSED', 'ARCHIVED') THEN e."updatedAt" ELSE NULL END,
  e."createdAt", e."updatedAt"
FROM "Event" e;

INSERT INTO "EventOccurrencePrize" (
  "id", "occurrenceId", "sourcePrizeId", "name", "description", "imageUrl", "prizeType",
  "fundingSource", "declaredValueCents", "redemptionInstructions", "status",
  "participationMode", "paidPriceCents", "targetGroupSize", "winnersPerGroup",
  "ruleVersion", "createdAt", "updatedAt"
)
SELECT
  'ocp_' || p."id", 'occ_' || p."eventId", p."id", p."name", p."description", p."imageUrl",
  p."prizeType", p."fundingSource", p."declaredValueCents", p."redemptionInstructions",
  p."status", p."participationMode", p."paidPriceCents", p."targetGroupSize",
  p."winnersPerGroup", p."ruleVersion", p."createdAt", p."updatedAt"
FROM "EventPrize" p;

ALTER TABLE "EventQueue" ADD COLUMN "occurrenceId" TEXT;
ALTER TABLE "EventQueue" ADD COLUMN "occurrencePrizeId" TEXT;
UPDATE "EventQueue" q
SET "occurrenceId" = 'occ_' || q."eventId",
    "occurrencePrizeId" = 'ocp_' || q."prizeId";
ALTER TABLE "EventQueue"
  ADD CONSTRAINT "EventQueue_occurrenceId_fkey"
  FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "EventQueue_occurrencePrizeId_occurrenceId_fkey"
  FOREIGN KEY ("occurrencePrizeId", "occurrenceId")
  REFERENCES "EventOccurrencePrize"("id", "occurrenceId") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "EventQueue_occurrenceId_status_idx" ON "EventQueue"("occurrenceId", "status");
CREATE UNIQUE INDEX "EventQueue_occurrencePrizeId_occurrenceId_key" ON "EventQueue"("occurrencePrizeId", "occurrenceId");

ALTER TABLE "EventCoupon" ADD COLUMN "occurrenceId" TEXT;
UPDATE "EventCoupon" c SET "occurrenceId" = 'occ_' || c."eventId";
ALTER TABLE "EventCoupon"
  ADD CONSTRAINT "EventCoupon_occurrenceId_fkey"
  FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "EventCoupon_occurrenceId_createdAt_idx" ON "EventCoupon"("occurrenceId", "createdAt");

ALTER TABLE "EventPayment" ADD COLUMN "occurrenceId" TEXT;
UPDATE "EventPayment" p SET "occurrenceId" = 'occ_' || p."eventId";
ALTER TABLE "EventPayment"
  ADD CONSTRAINT "EventPayment_occurrenceId_fkey"
  FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "EventPayment_occurrenceId_status_createdAt_idx" ON "EventPayment"("occurrenceId", "status", "createdAt");

-- Reusable prize templates may have one queue per occurrence snapshot.
DROP INDEX IF EXISTS "EventQueue_prizeId_key";
DROP INDEX IF EXISTS "EventQueue_prizeId_eventId_key";
CREATE INDEX "EventQueue_prizeId_eventId_idx" ON "EventQueue"("prizeId", "eventId");
