-- Independent database schema for the events platform. No legacy users or tables.
CREATE TYPE "EventUserRole" AS ENUM ('ADMIN', 'OPERATOR');
CREATE TYPE "EventAccountStatus" AS ENUM ('ACTIVE', 'BLOCKED');

CREATE TABLE "EventUser" (
  "id" TEXT NOT NULL,
  "username" TEXT NOT NULL,
  "fullName" TEXT,
  "passwordHash" TEXT NOT NULL,
  "role" "EventUserRole" NOT NULL,
  "status" "EventAccountStatus" NOT NULL DEFAULT 'ACTIVE',
  "mustChangePassword" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventUser_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventUser_username_key" UNIQUE ("username")
);
CREATE INDEX "EventUser_role_status_idx" ON "EventUser"("role", "status");

CREATE TABLE "EventSession" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventSession_tokenHash_key" UNIQUE ("tokenHash"),
  CONSTRAINT "EventSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "EventUser"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "EventSession_userId_expiresAt_idx" ON "EventSession"("userId", "expiresAt");
CREATE INDEX "EventSession_expiresAt_idx" ON "EventSession"("expiresAt");

CREATE TABLE "EventLoginAttemptBucket" (
  "keyHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "blockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventLoginAttemptBucket_pkey" PRIMARY KEY ("keyHash")
);
CREATE INDEX "EventLoginAttemptBucket_blockedUntil_idx" ON "EventLoginAttemptBucket"("blockedUntil");
CREATE INDEX "EventLoginAttemptBucket_windowStartedAt_idx" ON "EventLoginAttemptBucket"("windowStartedAt");

CREATE TABLE "EventAuditEvent" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventAuditEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventAuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "EventAuditEvent_entityType_entityId_createdAt_idx" ON "EventAuditEvent"("entityType", "entityId", "createdAt");
CREATE INDEX "EventAuditEvent_actorId_createdAt_idx" ON "EventAuditEvent"("actorId", "createdAt");

-- Dynamic event/prize queues. This is additive and does not modify the legacy general queue.
CREATE TYPE "EventMode" AS ENUM ('PAID', 'FREE');
CREATE TYPE "EventPrizeFundingSource" AS ENUM ('REVENUE_POOL', 'REGISTERED');
CREATE TYPE "EventStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CLOSED', 'ARCHIVED');
CREATE TYPE "EventParticipationMode" AS ENUM ('PAID_ONLY', 'FREE_ONLY', 'PAID_AND_FREE');
CREATE TYPE "EventQueueStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CLOSED', 'ARCHIVED');
CREATE TYPE "EventGroupStatus" AS ENUM ('OPEN', 'DRAWN', 'CLOSED');
CREATE TYPE "EventCouponOrigin" AS ENUM ('PAID', 'FREE');
CREATE TYPE "EventCouponStatus" AS ENUM ('PENDING_PAYMENT', 'ELIGIBLE', 'WINNER', 'REDEEMED', 'CANCELLED', 'REFUNDED');
CREATE TYPE "EventDrawTrigger" AS ENUM ('AUTOMATIC', 'MANUAL');

CREATE TABLE "Event" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "status" "EventStatus" NOT NULL DEFAULT 'PAUSED',
  "mode" "EventMode" NOT NULL DEFAULT 'FREE',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Event_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Event_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Event_dates_check" CHECK ("endsAt" IS NULL OR "startsAt" IS NULL OR "endsAt" > "startsAt")
);

CREATE TABLE "EventOperator" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventOperator_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventOperator_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventOperator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "EventPrize" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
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
  CONSTRAINT "EventPrize_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventPrize_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventPrize_id_eventId_key" UNIQUE ("id", "eventId"),
  CONSTRAINT "EventPrize_values_check" CHECK (
    "targetGroupSize" > 0 AND "winnersPerGroup" > 0 AND "winnersPerGroup" <= "targetGroupSize"
    AND ("declaredValueCents" IS NULL OR "declaredValueCents" >= 0)
    AND ("paidPriceCents" IS NULL OR "paidPriceCents" >= 100)
    AND ("participationMode" <> 'PAID_ONLY' OR "paidPriceCents" IS NOT NULL)
    AND ("participationMode" <> 'PAID_AND_FREE' OR "paidPriceCents" IS NOT NULL)
  )
);

CREATE TABLE "EventQueue" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "prizeId" TEXT NOT NULL,
  "status" "EventQueueStatus" NOT NULL DEFAULT 'ACTIVE',
  "participationMode" "EventParticipationMode" NOT NULL,
  "paidPriceCents" INTEGER,
  "targetGroupSize" INTEGER NOT NULL,
  "winnersPerGroup" INTEGER NOT NULL,
  "ruleVersion" INTEGER NOT NULL DEFAULT 1,
  "nextGroupSequence" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventQueue_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventQueue_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventQueue_prizeId_eventId_fkey" FOREIGN KEY ("prizeId", "eventId") REFERENCES "EventPrize"("id", "eventId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventQueue_id_eventId_prizeId_key" UNIQUE ("id", "eventId", "prizeId"),
  CONSTRAINT "EventQueue_values_check" CHECK (
    "targetGroupSize" > 0 AND "winnersPerGroup" > 0 AND "winnersPerGroup" <= "targetGroupSize"
    AND "nextGroupSequence" > 0
    AND ("paidPriceCents" IS NULL OR "paidPriceCents" >= 100)
    AND ("participationMode" <> 'PAID_ONLY' OR "paidPriceCents" IS NOT NULL)
    AND ("participationMode" <> 'PAID_AND_FREE' OR "paidPriceCents" IS NOT NULL)
  )
);

CREATE TABLE "EventGroup" (
  "id" TEXT NOT NULL,
  "queueId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "status" "EventGroupStatus" NOT NULL DEFAULT 'OPEN',
  "targetGroupSize" INTEGER NOT NULL,
  "winnersPerGroup" INTEGER NOT NULL,
  "participationMode" "EventParticipationMode" NOT NULL,
  "paidPriceCents" INTEGER,
  "ruleVersion" INTEGER NOT NULL,
  "ruleSnapshot" JSONB NOT NULL,
  "eligibleCount" INTEGER NOT NULL DEFAULT 0,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  CONSTRAINT "EventGroup_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventGroup_queueId_fkey" FOREIGN KEY ("queueId") REFERENCES "EventQueue"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventGroup_queueId_sequence_key" UNIQUE ("queueId", "sequence"),
  CONSTRAINT "EventGroup_id_queueId_key" UNIQUE ("id", "queueId"),
  CONSTRAINT "EventGroup_values_check" CHECK (
    "sequence" > 0 AND "targetGroupSize" > 0 AND "winnersPerGroup" > 0
    AND "winnersPerGroup" <= "targetGroupSize" AND "eligibleCount" >= 0
    AND ("paidPriceCents" IS NULL OR "paidPriceCents" >= 100)
  )
);

CREATE TABLE "EventCoupon" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "prizeId" TEXT NOT NULL,
  "queueId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "issuedByUserId" TEXT NOT NULL,
  "publicCode" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "origin" "EventCouponOrigin" NOT NULL,
  "status" "EventCouponStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "paidPriceCents" INTEGER,
  "paymentReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "eligibleAt" TIMESTAMP(3),
  CONSTRAINT "EventCoupon_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventCoupon_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventCoupon_prizeId_eventId_fkey" FOREIGN KEY ("prizeId", "eventId") REFERENCES "EventPrize"("id", "eventId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventCoupon_queueId_eventId_prizeId_fkey" FOREIGN KEY ("queueId", "eventId", "prizeId") REFERENCES "EventQueue"("id", "eventId", "prizeId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventCoupon_groupId_queueId_fkey" FOREIGN KEY ("groupId", "queueId") REFERENCES "EventGroup"("id", "queueId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventCoupon_issuedByUserId_fkey" FOREIGN KEY ("issuedByUserId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventCoupon_publicCode_key" UNIQUE ("publicCode"),
  CONSTRAINT "EventCoupon_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "EventCoupon_paymentReference_key" UNIQUE ("paymentReference"),
  CONSTRAINT "EventCoupon_payment_values_check" CHECK (
    ("origin" = 'FREE' AND "paidPriceCents" IS NULL AND "paymentReference" IS NULL AND "status" <> 'PENDING_PAYMENT')
    OR ("origin" = 'PAID' AND "paidPriceCents" IS NOT NULL AND "paidPriceCents" >= 100 AND ("status" <> 'ELIGIBLE' OR "paymentReference" IS NOT NULL))
  )
);

CREATE TABLE "EventDrawResult" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "eligibleCount" INTEGER NOT NULL,
  "prizeValueCents" INTEGER,
  "trigger" "EventDrawTrigger" NOT NULL DEFAULT 'AUTOMATIC',
  "winners" JSONB NOT NULL,
  "drawnAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorId" TEXT,
  CONSTRAINT "EventDrawResult_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventDrawResult_groupId_key" UNIQUE ("groupId"),
  CONSTRAINT "EventDrawResult_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "EventGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventDrawResult_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "EventUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventDrawResult_eligibleCount_check" CHECK ("eligibleCount" >= 0)
);

CREATE UNIQUE INDEX "EventOperator_eventId_userId_key" ON "EventOperator"("eventId", "userId");
CREATE INDEX "EventOperator_userId_active_idx" ON "EventOperator"("userId", "active");
CREATE INDEX "EventOperator_eventId_active_idx" ON "EventOperator"("eventId", "active");
CREATE INDEX "Event_status_startsAt_endsAt_idx" ON "Event"("status", "startsAt", "endsAt");
CREATE INDEX "Event_createdById_createdAt_idx" ON "Event"("createdById", "createdAt");
CREATE INDEX "EventPrize_eventId_status_createdAt_idx" ON "EventPrize"("eventId", "status", "createdAt");
CREATE UNIQUE INDEX "EventQueue_prizeId_key" ON "EventQueue"("prizeId");
CREATE UNIQUE INDEX "EventQueue_prizeId_eventId_key" ON "EventQueue"("prizeId", "eventId");
CREATE INDEX "EventQueue_eventId_status_idx" ON "EventQueue"("eventId", "status");
CREATE UNIQUE INDEX "EventGroup_one_open_per_queue_key" ON "EventGroup"("queueId") WHERE "status" = 'OPEN';
CREATE INDEX "EventGroup_queueId_status_sequence_idx" ON "EventGroup"("queueId", "status", "sequence");
CREATE INDEX "EventCoupon_eventId_createdAt_idx" ON "EventCoupon"("eventId", "createdAt");
CREATE INDEX "EventCoupon_prizeId_createdAt_idx" ON "EventCoupon"("prizeId", "createdAt");
CREATE INDEX "EventCoupon_queueId_groupId_status_idx" ON "EventCoupon"("queueId", "groupId", "status");
CREATE INDEX "EventCoupon_issuedByUserId_createdAt_idx" ON "EventCoupon"("issuedByUserId", "createdAt");
CREATE INDEX "EventDrawResult_actorId_drawnAt_idx" ON "EventDrawResult"("actorId", "drawnAt");

CREATE TYPE "EventPaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'EXPIRED', 'CANCELLED', 'FAILED');

CREATE TABLE "EventPayment" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "prizeId" TEXT NOT NULL,
  "queueId" TEXT NOT NULL,
  "issuedByUserId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "externalReference" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'ASAAS',
  "providerPaymentId" TEXT,
  "providerQrCodeId" TEXT,
  "providerStatus" TEXT,
  "pixCopyPaste" TEXT,
  "pixQrCodeBase64" TEXT,
  "status" "EventPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3),
  "confirmedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventPayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventPayment_queueId_eventId_prizeId_fkey"
    FOREIGN KEY ("queueId", "eventId", "prizeId")
    REFERENCES "EventQueue"("id", "eventId", "prizeId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventPayment_issuedByUserId_fkey"
    FOREIGN KEY ("issuedByUserId") REFERENCES "EventUser"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventPayment_amountCents_check" CHECK ("amountCents" > 0),
  CONSTRAINT "EventPayment_confirmedAt_check" CHECK (
    ("status" = 'CONFIRMED' AND "confirmedAt" IS NOT NULL)
    OR ("status" <> 'CONFIRMED' AND "confirmedAt" IS NULL)
  )
);

CREATE UNIQUE INDEX "EventPayment_idempotencyKey_key" ON "EventPayment"("idempotencyKey");
CREATE UNIQUE INDEX "EventPayment_externalReference_key" ON "EventPayment"("externalReference");
CREATE UNIQUE INDEX "EventPayment_providerPaymentId_key" ON "EventPayment"("providerPaymentId");
CREATE UNIQUE INDEX "EventPayment_providerQrCodeId_key" ON "EventPayment"("providerQrCodeId");
CREATE INDEX "EventPayment_eventId_status_createdAt_idx" ON "EventPayment"("eventId", "status", "createdAt");
CREATE INDEX "EventPayment_queueId_status_createdAt_idx" ON "EventPayment"("queueId", "status", "createdAt");
CREATE INDEX "EventPayment_issuedByUserId_createdAt_idx" ON "EventPayment"("issuedByUserId", "createdAt");
CREATE INDEX "EventPayment_status_updatedAt_idx" ON "EventPayment"("status", "updatedAt");

ALTER TABLE "EventCoupon" ADD COLUMN "eventPaymentId" TEXT;
CREATE UNIQUE INDEX "EventCoupon_eventPaymentId_key" ON "EventCoupon"("eventPaymentId");
ALTER TABLE "EventCoupon"
  ADD CONSTRAINT "EventCoupon_eventPaymentId_fkey"
  FOREIGN KEY ("eventPaymentId") REFERENCES "EventPayment"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "EventPaymentDistribution" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "prizeShareCents" INTEGER NOT NULL,
  "organizerShareCents" INTEGER NOT NULL,
  "platformShareCents" INTEGER NOT NULL,
  "algorithmVersion" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventPaymentDistribution_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventPaymentDistribution_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "EventPayment"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventPaymentDistribution_amounts_check" CHECK (
    "amountCents" > 0
    AND "prizeShareCents" >= 0
    AND "organizerShareCents" >= 0
    AND "platformShareCents" >= 0
    AND "prizeShareCents" + "organizerShareCents" + "platformShareCents" = "amountCents"
    AND "algorithmVersion" > 0
  )
);
CREATE UNIQUE INDEX "EventPaymentDistribution_paymentId_key" ON "EventPaymentDistribution"("paymentId");
CREATE INDEX "EventPaymentDistribution_createdAt_idx" ON "EventPaymentDistribution"("createdAt");
