import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { authPrisma } from "@/lib/auth/session";

const MAX_INT = 2_147_483_647;

function makePublicCode() {
  return randomBytes(18).toString("base64url");
}

export function chooseDistinct<T>(items: T[], count: number): T[] {
  if (!Number.isSafeInteger(count) || count < 1 || count > items.length) {
    throw new Error("COUPON_DRAW_WINNER_COUNT_INVALID");
  }
  const pool = [...items];
  for (let index = 0; index < count; index += 1) {
    const selected = index + randomInt(pool.length - index);
    [pool[index], pool[selected]] = [pool[selected]!, pool[index]!];
  }
  return pool.slice(0, count);
}

export function calculateFinancialSharesCents(amountCents: number) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 100 || amountCents > MAX_INT) {
    throw new Error("COUPON_FINANCIAL_ALLOCATION_INPUT_INVALID");
  }
  const amount = BigInt(amountCents);
  const prizeShareCents = Number((amount * 4_000n + 5_000n) / 10_000n);
  const platformShareCents = Number((amount * 4_000n + 5_000n) / 10_000n);
  const storeShareCents = amountCents - prizeShareCents - platformShareCents;
  if (storeShareCents < 0) throw new Error("COUPON_FINANCIAL_ALLOCATION_INVARIANT");
  return { prizeShareCents, platformShareCents, storeShareCents };
}

export function calculatePrizeAllocationCents(totalPrizePoolCents: bigint, totalPlatformShareCents: bigint, totalStoreShareCents: bigint, winnersCount: number) {
  if (typeof totalPrizePoolCents !== "bigint" || totalPrizePoolCents < 0n
    || typeof totalPlatformShareCents !== "bigint" || totalPlatformShareCents < 0n
    || typeof totalStoreShareCents !== "bigint" || totalStoreShareCents < 0n
    || !Number.isSafeInteger(winnersCount) || winnersCount < 1) {
    throw new Error("COUPON_PRIZE_ALLOCATION_INPUT_INVALID");
  }
  const prizePerWinner = totalPrizePoolCents / BigInt(winnersCount + 1);
  if (prizePerWinner < 1n || prizePerWinner > BigInt(MAX_INT)) {
    throw new Error("COUPON_BATCH_PRIZE_POOL_INSUFFICIENT");
  }
  const bankReservedCents = totalPrizePoolCents - prizePerWinner * BigInt(winnersCount);
  return {
    totalCommissionCents: totalPlatformShareCents,
    prizePoolCents: totalPrizePoolCents,
    platformShareCents: totalPlatformShareCents,
    storeShareCents: totalStoreShareCents,
    bankReservedCents,
    prizePerWinnerCents: Number(prizePerWinner),
  };
}

export function resolveStoreCommissionRate(amountCents: number, _legacyRateBasisPoints = 4_000) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 100
    || !Number.isSafeInteger(_legacyRateBasisPoints)) {
    throw new Error("COUPON_STORE_COMMISSION_NOT_CONFIGURED");
  }
  return 4_000;
}

export function calculatePlatformFeeCents(amountCents: number, _legacyRateBasisPoints = 4_000) {
  return calculateFinancialSharesCents(amountCents).platformShareCents;
}

export function resolveStoreCommissionRate(amountCents: number, rateBasisPoints: number) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 100
    || !Number.isSafeInteger(rateBasisPoints) || rateBasisPoints < 1 || rateBasisPoints > 10000) {
    throw new Error("COUPON_STORE_COMMISSION_NOT_CONFIGURED");
  }
  return rateBasisPoints;
}

export function calculatePlatformFeeCents(amountCents: number, rateBasisPoints: number) {
  const numerator = BigInt(amountCents) * BigInt(rateBasisPoints);
  const fee = (numerator + 5_000n) / 10_000n;
  if (fee > BigInt(MAX_INT)) throw new Error("COUPON_PLATFORM_FEE_OUT_OF_RANGE");
  return Number(fee);
}

/**
 * Issues into the single global draw queue. Store commission is snapshotted
 * per coupon, but batch membership and draw sequencing are global.
 */

const GLOBAL_QUEUE_STATE_ID = "global";
const GLOBAL_DRAW_CONFIG_ID = "global";

async function issueSharedCoupon(
  tx: Prisma.TransactionClient,
  input: { idempotencyKey: string; purchaseAmountCents: number },
  actor: { id: string },
  store: { id: string },
  commissionRateBasisPoints: number,
  platformFeeCents: number,
  prizeShareCents: number,
  storeShareCents: number,
) {
  const configs = await tx.$queryRaw<Array<{ batchSize: number; winnersPerBatch: number; version: number }>>`
    SELECT "batchSize", "winnersPerBatch", "version"
    FROM "CouponDrawConfig"
    WHERE "id" = ${GLOBAL_DRAW_CONFIG_ID}
    FOR SHARE
  `;
  const config = configs[0];
  if (!config) throw new Error("COUPON_SHARED_DRAW_CONFIG_UNAVAILABLE");

  await tx.$executeRaw`
    INSERT INTO "CouponQueueState"
      ("id", "storeId", "currentBatchId", "currentBatchSequence", "currentBatchCount", "nextBatchSequence", "updatedAt")
    VALUES (${GLOBAL_QUEUE_STATE_ID}, NULL, NULL, 1, 0, 1, NOW())
    ON CONFLICT ("id") DO NOTHING
  `;
  const queues = await tx.$queryRaw<Array<{
    currentBatchId: string | null;
    currentBatchSequence: number;
    currentBatchCount: number;
    nextBatchSequence: number;
  }>>`
    SELECT "currentBatchId", "currentBatchSequence", "currentBatchCount", "nextBatchSequence"
    FROM "CouponQueueState"
    WHERE "id" = ${GLOBAL_QUEUE_STATE_ID}
    FOR UPDATE
  `;
  const queue = queues[0];
  if (!queue) throw new Error("COUPON_QUEUE_STATE_UNAVAILABLE");

  let currentBatchId = queue.currentBatchId;
  const currentBatchSequence = queue.currentBatchSequence;
  let currentBatchCount = queue.currentBatchCount;
  let nextBatchSequence = queue.nextBatchSequence;
  if (!currentBatchId) {
    const firstBatch = await tx.couponBatch.create({
      data: {
        storeId: null,
        sequenceNumber: currentBatchSequence,
        batchSize: config.batchSize,
        winnersPerBatch: config.winnersPerBatch,
        ruleVersion: config.version,
      },
    });
    currentBatchId = firstBatch.id;
    currentBatchCount = 0;
    nextBatchSequence = currentBatchSequence + 1;
    await tx.couponQueueState.update({
      where: { id: GLOBAL_QUEUE_STATE_ID },
      data: {
        currentBatchId,
        currentBatchSequence,
        currentBatchCount: 0,
        nextBatchSequence,
      },
    });
  }

  const currentBatch = await tx.couponBatch.findUnique({
    where: { id: currentBatchId },
    select: { id: true, storeId: true, sequenceNumber: true, batchSize: true, winnersPerBatch: true, ruleVersion: true, status: true },
  });
  if (!currentBatch || currentBatch.storeId !== null || currentBatch.status !== "OPEN") {
    throw new Error("COUPON_QUEUE_STATE_UNAVAILABLE");
  }

  // The database membership count is authoritative; audit and block before any capacity check.
  const actualMemberCount = await tx.coupon.count({ where: { batchId: currentBatch.id } });
  if (actualMemberCount !== currentBatchCount) {
    await tx.auditEvent.create({ data: {
      actorId: actor.id,
      action: "COUPON_QUEUE_COUNTER_DIVERGENCE",
      entityType: "CouponBatch",
      entityId: currentBatch.id,
      metadata: {
        queueCounter: currentBatchCount,
        databaseMemberCount: actualMemberCount,
        source: "coupon-issuance",
      },
    } });
    throw new Error(`COUPON_QUEUE_COUNTER_DIVERGENCE:${currentBatch.id}:${currentBatchCount}:${actualMemberCount}`);
  }
  if (actualMemberCount >= currentBatch.batchSize) {
    throw new Error("COUPON_QUEUE_STATE_UNAVAILABLE");
  }

  const slotCount = actualMemberCount + 1;
  await tx.couponQueueState.update({
    where: { id: GLOBAL_QUEUE_STATE_ID },
    data: { currentBatchCount: slotCount },
  });
  const coupon = await tx.coupon.create({
    data: {
      publicCode: makePublicCode(),
      idempotencyKey: input.idempotencyKey,
      storeId: store.id,
      issuedById: actor.id,
      batchId: currentBatch.id,
      purchaseAmountCents: input.purchaseAmountCents,
      commissionRateBasisPoints,
      platformFeeCents,
      prizeShareCents,
      storeShareCents,
    },
  });

  let savedCoupon = coupon;
  let batch: {
    id: string;
    sequenceNumber: number;
    status: "OPEN" | "DRAWN";
    completedAt: Date | null;
    batchSize: number;
    winnersPerBatch: number;
    ruleVersion: number;
    prizePerWinnerCents: number | null;
  };

  if (slotCount === currentBatch.batchSize) {
    const members = await tx.coupon.findMany({
      where: { batchId: currentBatch.id },
      select: { id: true, platformFeeCents: true, prizeShareCents: true, storeShareCents: true },
    });
    if (members.length !== currentBatch.batchSize) throw new Error("COUPON_BATCH_COMPLETION_INVARIANT");
    const allocation = calculatePrizeAllocationCents(
      members.reduce((sum, member) => sum + BigInt(member.prizeShareCents), 0n),
      members.reduce((sum, member) => sum + BigInt(member.platformFeeCents), 0n),
      members.reduce((sum, member) => sum + BigInt(member.storeShareCents), 0n),
      currentBatch.winnersPerBatch,
    );
    const winners = chooseDistinct(members, currentBatch.winnersPerBatch);
    const winnerIds = winners.map((winner) => winner.id);
    const now = new Date();
    const deadline = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const marked = await tx.coupon.updateMany({
      where: { id: { in: winnerIds }, batchId: currentBatch.id, status: "ACTIVE" },
      data: { status: "WINNER", drawnAt: now, customerRedemptionDeadline: deadline },
    });
    if (marked.count !== currentBatch.winnersPerBatch) throw new Error("COUPON_BATCH_WINNER_INVARIANT");
    if (winnerIds.includes(coupon.id)) savedCoupon = await tx.coupon.findUniqueOrThrow({ where: { id: coupon.id } });

    const drawnBatch = await tx.couponBatch.update({
      where: { id: currentBatch.id },
      data: {
        status: "DRAWN", completedAt: now,
        totalCommissionCents: allocation.totalCommissionCents,
        prizePoolCents: allocation.prizePoolCents,
        platformShareCents: allocation.platformShareCents,
        storeShareCents: allocation.storeShareCents,
        bankReservedCents: allocation.bankReservedCents,
        prizePerWinnerCents: allocation.prizePerWinnerCents,
        prizeRuleVersion: 2,
      },
    });
    const latestConfigs = await tx.$queryRaw<Array<{ batchSize: number; winnersPerBatch: number; version: number }>>`
      SELECT "batchSize", "winnersPerBatch", "version"
      FROM "CouponDrawConfig"
      WHERE "id" = ${GLOBAL_DRAW_CONFIG_ID}
      FOR SHARE
    `;
    const nextRule = latestConfigs[0];
    if (!nextRule) throw new Error("COUPON_SHARED_DRAW_CONFIG_UNAVAILABLE");
    const nextBatch = await tx.couponBatch.create({
      data: {
        storeId: null,
        sequenceNumber: nextBatchSequence,
        batchSize: nextRule.batchSize,
        winnersPerBatch: nextRule.winnersPerBatch,
        ruleVersion: nextRule.version,
      },
    });
    await tx.couponQueueState.update({
      where: { id: GLOBAL_QUEUE_STATE_ID },
      data: {
        currentBatchId: nextBatch.id,
        currentBatchSequence: nextBatch.sequenceNumber,
        currentBatchCount: 0,
        nextBatchSequence: { increment: 1 },
      },
    });
    batch = {
      id: drawnBatch.id,
      sequenceNumber: drawnBatch.sequenceNumber,
      status: "DRAWN",
      completedAt: drawnBatch.completedAt,
      batchSize: currentBatch.batchSize,
      winnersPerBatch: currentBatch.winnersPerBatch,
      ruleVersion: currentBatch.ruleVersion,
      prizePerWinnerCents: allocation.prizePerWinnerCents,
    };
  } else {
    batch = {
      id: currentBatch.id,
      sequenceNumber: currentBatch.sequenceNumber,
      status: "OPEN",
      completedAt: null,
      batchSize: currentBatch.batchSize,
      winnersPerBatch: currentBatch.winnersPerBatch,
      ruleVersion: currentBatch.ruleVersion,
      prizePerWinnerCents: null,
    };
  }

  return { coupon: savedCoupon, batch, replayed: false };
}


export async function updateGlobalCouponDrawConfig(input: {
  batchSize: number;
  winnersPerBatch: number;
  actorId: string;
}) {
  if (!Number.isSafeInteger(input.batchSize) || input.batchSize < 1 || input.batchSize > 100000
    || !Number.isSafeInteger(input.winnersPerBatch) || input.winnersPerBatch < 1
    || input.winnersPerBatch > input.batchSize) {
    throw new Error("COUPON_SHARED_DRAW_CONFIG_INVALID");
  }

  const result = await authPrisma.$transaction(async (tx) => {
    // All issuers and config changes lock config before the single global queue.
    const configs = await tx.$queryRaw<Array<{ batchSize: number; winnersPerBatch: number; version: number }>>`
      SELECT "batchSize", "winnersPerBatch", "version"
      FROM "CouponDrawConfig" WHERE "id" = ${GLOBAL_DRAW_CONFIG_ID} FOR UPDATE
    `;
    const previous = configs[0];

    await tx.$executeRaw`
      INSERT INTO "CouponQueueState"
        ("id", "storeId", "currentBatchId", "currentBatchSequence", "currentBatchCount", "nextBatchSequence", "updatedAt")
      VALUES (${GLOBAL_QUEUE_STATE_ID}, NULL, NULL, 1, 0, 1, NOW())
      ON CONFLICT ("id") DO NOTHING
    `;
    const queues = await tx.$queryRaw<Array<{
      currentBatchId: string | null; currentBatchSequence: number; currentBatchCount: number; nextBatchSequence: number;
    }>>`
      SELECT "currentBatchId", "currentBatchSequence", "currentBatchCount", "nextBatchSequence"
      FROM "CouponQueueState" WHERE "id" = ${GLOBAL_QUEUE_STATE_ID} FOR UPDATE
    `;
    const queue = queues[0];
    if (!queue) throw new Error("COUPON_QUEUE_STATE_UNAVAILABLE");

    let batch: { id: string; status: string; storeId: string | null } | null = null;
    let actualCount = 0;
    if (queue.currentBatchId) {
      batch = await tx.couponBatch.findUnique({
        where: { id: queue.currentBatchId },
        select: { id: true, status: true, storeId: true },
      });
      if (!batch || batch.storeId !== null || batch.status !== "OPEN") throw new Error("COUPON_QUEUE_STATE_UNAVAILABLE");
      actualCount = await tx.coupon.count({ where: { batchId: batch.id } });
      if (actualCount !== queue.currentBatchCount) {
        await tx.auditEvent.create({ data: {
          actorId: input.actorId, action: "COUPON_QUEUE_COUNTER_DIVERGENCE",
          entityType: "CouponBatch", entityId: batch.id,
          metadata: { queueCounter: queue.currentBatchCount, databaseMemberCount: actualCount, source: "draw-config-update" },
        } });
        return { divergence: true as const, config: previous ?? null };
      }
    }

    const nextVersion = (previous?.version ?? 0) + 1;
    const updated = await tx.couponDrawConfig.upsert({
      where: { id: GLOBAL_DRAW_CONFIG_ID },
      create: { id: GLOBAL_DRAW_CONFIG_ID, batchSize: input.batchSize, winnersPerBatch: input.winnersPerBatch, version: nextVersion, updatedById: input.actorId },
      update: { batchSize: input.batchSize, winnersPerBatch: input.winnersPerBatch, version: nextVersion, updatedById: input.actorId },
    });

    if (!batch) {
      const first = await tx.couponBatch.create({ data: {
        storeId: null, sequenceNumber: queue.currentBatchSequence,
        batchSize: input.batchSize, winnersPerBatch: input.winnersPerBatch, ruleVersion: updated.version,
      } });
      await tx.couponQueueState.update({ where: { id: GLOBAL_QUEUE_STATE_ID }, data: {
        currentBatchId: first.id, currentBatchCount: 0, nextBatchSequence: queue.currentBatchSequence + 1,
      } });
    } else if (actualCount >= input.batchSize) {
      const members = await tx.coupon.findMany({
        where: { batchId: batch.id },
        select: { id: true, platformFeeCents: true, prizeShareCents: true, storeShareCents: true },
      });
      if (members.length !== actualCount) throw new Error("COUPON_BATCH_COMPLETION_INVARIANT");
      const allocation = calculatePrizeAllocationCents(
        members.reduce((sum, member) => sum + BigInt(member.prizeShareCents), 0n),
        members.reduce((sum, member) => sum + BigInt(member.platformFeeCents), 0n),
        members.reduce((sum, member) => sum + BigInt(member.storeShareCents), 0n),
        input.winnersPerBatch,
      );
      const winnerIds = chooseDistinct(members, input.winnersPerBatch).map((member) => member.id);
      const now = new Date();
      const deadline = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const marked = await tx.coupon.updateMany({
        where: { id: { in: winnerIds }, batchId: batch.id, status: "ACTIVE" },
        data: { status: "WINNER", drawnAt: now, customerRedemptionDeadline: deadline },
      });
      if (marked.count !== input.winnersPerBatch) throw new Error("COUPON_BATCH_WINNER_INVARIANT");
      await tx.couponBatch.update({ where: { id: batch.id }, data: {
        status: "DRAWN", completedAt: now, batchSize: actualCount,
        winnersPerBatch: input.winnersPerBatch, ruleVersion: updated.version,
        totalCommissionCents: allocation.totalCommissionCents, prizePoolCents: allocation.prizePoolCents,
        platformShareCents: allocation.platformShareCents, storeShareCents: allocation.storeShareCents, bankReservedCents: allocation.bankReservedCents,
        prizePerWinnerCents: allocation.prizePerWinnerCents, prizeRuleVersion: 2,
      } });
      const next = await tx.couponBatch.create({ data: {
        storeId: null, sequenceNumber: queue.nextBatchSequence,
        batchSize: input.batchSize, winnersPerBatch: input.winnersPerBatch, ruleVersion: updated.version,
      } });
      await tx.couponQueueState.update({ where: { id: GLOBAL_QUEUE_STATE_ID }, data: {
        currentBatchId: next.id, currentBatchSequence: next.sequenceNumber,
        currentBatchCount: 0, nextBatchSequence: { increment: 1 },
      } });
    } else {
      await tx.couponBatch.update({ where: { id: batch.id }, data: {
        batchSize: input.batchSize, winnersPerBatch: input.winnersPerBatch, ruleVersion: updated.version,
      } });
    }

    await tx.auditEvent.create({ data: {
      actorId: input.actorId, action: "SHARED_COUPON_DRAW_CONFIG_UPDATED",
      entityType: "CouponDrawConfig", entityId: GLOBAL_DRAW_CONFIG_ID,
      metadata: {
        batchSizeBefore: previous?.batchSize ?? null, batchSizeAfter: updated.batchSize,
        winnersPerBatchBefore: previous?.winnersPerBatch ?? null, winnersPerBatchAfter: updated.winnersPerBatch,
        version: updated.version, activeBatchMemberCount: actualCount,
      },
    } });
    return { divergence: false as const, config: updated };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 15_000, timeout: 30_000 });

  if (result.divergence) throw new Error("COUPON_QUEUE_COUNTER_DIVERGENCE");
  return result.config;
}

/**
 * Reconciles only the global queue counter to the actual membership count.
 * It never moves or deletes coupons and refuses a full batch so that a draw
 * cannot be bypassed by a counter repair.
 */
export async function reconcileGlobalCouponQueueCounter(actorId: string) {
  return authPrisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "CouponDrawConfig" WHERE "id" = ${GLOBAL_DRAW_CONFIG_ID} FOR SHARE`;
    const queues = await tx.$queryRaw<Array<{
      currentBatchId: string | null; currentBatchCount: number;
    }>>`
      SELECT "currentBatchId", "currentBatchCount"
      FROM "CouponQueueState" WHERE "id" = ${GLOBAL_QUEUE_STATE_ID} FOR UPDATE
    `;
    const queue = queues[0];
    if (!queue?.currentBatchId) throw new Error("COUPON_QUEUE_STATE_UNAVAILABLE");
    const batch = await tx.couponBatch.findUnique({
      where: { id: queue.currentBatchId },
      select: { id: true, storeId: true, status: true, batchSize: true },
    });
    if (!batch || batch.storeId !== null || batch.status !== "OPEN") {
      throw new Error("COUPON_QUEUE_STATE_UNAVAILABLE");
    }
    const actualCount = await tx.coupon.count({ where: { batchId: batch.id } });
    if (actualCount >= batch.batchSize) throw new Error("COUPON_QUEUE_RECONCILIATION_REQUIRES_DRAW");
    await tx.couponQueueState.update({
      where: { id: GLOBAL_QUEUE_STATE_ID },
      data: { currentBatchCount: actualCount },
    });
    await tx.auditEvent.create({ data: {
      actorId,
      action: "COUPON_QUEUE_COUNTER_RECONCILED",
      entityType: "CouponBatch",
      entityId: batch.id,
      metadata: {
        previousQueueCounter: queue.currentBatchCount,
        databaseMemberCount: actualCount,
        couponsMoved: 0,
        couponsDeleted: 0,
      },
    } });
    return { batchId: batch.id, previousCount: queue.currentBatchCount, reconciledCount: actualCount };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 15_000, timeout: 30_000 });
}

export async function issueCoupon(input: {
  issuedById: string;
  idempotencyKey: string;
  purchaseAmountCents: number;
}) {
  if (!input.issuedById.trim()
    || input.idempotencyKey.length < 16
    || input.idempotencyKey.length > 200
    || !Number.isSafeInteger(input.purchaseAmountCents)
    || input.purchaseAmountCents < 1
    || input.purchaseAmountCents > MAX_INT) {
    throw new Error("COUPON_ISSUE_INPUT_INVALID");
  }

  try {
    return await authPrisma.$transaction(async (tx) => {
      const actor = await tx.user.findUnique({
        where: { id: input.issuedById },
        select: { id: true, role: true, status: true, storeId: true },
      });
      if (!actor || actor.status !== "ACTIVE" || actor.role !== "CASHIER" || !actor.storeId) {
        throw new Error("COUPON_ISSUER_FORBIDDEN");
      }

      // Serialize this store only before reading its mutable rules. Other stores remain independent.
      await tx.$queryRaw`SELECT "id" FROM "Store" WHERE "id" = ${actor.storeId} FOR UPDATE`;
      const store = await tx.store.findUnique({
        where: { id: actor.storeId },
        select: {
          id: true,
          status: true,
          couponDrawMode: true,
          couponLimit: true,
          couponBatchSize: true,
          couponWinnersPerBatch: true,
          couponDrawRuleVersion: true,
        },
      });
      if (!store || store.status !== "ACTIVE") throw new Error("COUPON_STORE_INACTIVE");
      const existing = await tx.coupon.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) {
        if (existing.storeId !== store.id || existing.issuedById !== actor.id) {
          throw new Error("COUPON_IDEMPOTENCY_KEY_CONFLICT");
        }
        const batch = await tx.couponBatch.findUnique({ where: { id: existing.batchId } });
        return { coupon: existing, batch, replayed: true };
      }

      if (input.purchaseAmountCents < 100) throw new Error("COUPON_PURCHASE_BELOW_MINIMUM");

      const commissionRateBasisPoints = resolveStoreCommissionRate(input.purchaseAmountCents);
      const { prizeShareCents, platformShareCents, storeShareCents } = calculateFinancialSharesCents(input.purchaseAmountCents);
      const platformFeeCents = platformShareCents;
      if (platformFeeCents > 0) {
        // Enforce the cap in the database statement itself. Comparing the two
        // columns avoids relying on a previously-read limit/counter snapshot and
        // makes concurrent terminal reservations atomic under PostgreSQL.
        const reserved = await tx.$queryRaw<Array<{ id: string }>>`
          UPDATE "Store"
          SET "outstandingCouponCount" = "outstandingCouponCount" + 1
          WHERE "id" = ${store.id}
            AND "status" = 'ACTIVE'
            AND "outstandingCouponCount" < "couponLimit"
          RETURNING "id"
        `;
        if (reserved.length !== 1) throw new Error("COUPON_STORE_BILLING_LIMIT_REACHED");
      }

      const raced = await tx.coupon.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (raced) {
        if (raced.storeId !== store.id || raced.issuedById !== actor.id) {
          throw new Error("COUPON_IDEMPOTENCY_KEY_CONFLICT");
        }
        if (platformFeeCents > 0) {
          const released = await tx.store.updateMany({
            where: { id: store.id, outstandingCouponCount: { gte: 1 } },
            data: { outstandingCouponCount: { decrement: 1 } },
          });
          if (released.count !== 1) throw new Error("COUPON_STORE_COUNTER_INVARIANT");
        }
        const batch = await tx.couponBatch.findUnique({ where: { id: raced.batchId } });
        return { coupon: raced, batch, replayed: true };
      }

      // All stores join one continuous global draw queue; store-level modes are legacy metadata.
      return await issueSharedCoupon(tx, input, actor, store, commissionRateBasisPoints, platformFeeCents, prizeShareCents, storeShareCents);

    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 15_000, timeout: 30_000 });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("COUPON_QUEUE_COUNTER_DIVERGENCE:")) {
      const [, batchId, expected, actual] = error.message.split(":");
      await authPrisma.auditEvent.create({ data: {
        action: "COUPON_QUEUE_COUNTER_DIVERGENCE", entityType: "CouponBatch", entityId: batchId,
        metadata: { queueCounter: Number(expected), databaseMemberCount: Number(actual), source: "coupon-issuance" },
      } });
      throw new Error("COUPON_QUEUE_COUNTER_DIVERGENCE");
    }
    const existing = await authPrisma.coupon.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      if (existing.issuedById !== input.issuedById) {
        throw new Error("COUPON_IDEMPOTENCY_KEY_CONFLICT");
      }
      const batch = await authPrisma.couponBatch.findUnique({ where: { id: existing.batchId } });
      return { coupon: existing, batch, replayed: true };
    }
    throw error;
  }
}
