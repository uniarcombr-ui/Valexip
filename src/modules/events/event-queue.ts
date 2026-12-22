import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { Prisma } from "@/generated/events-prisma/client";
import { eventsPrisma } from "@/lib/events/prisma";
import { blockOperatorsWithCashDebtsForClosedGroup } from "@/modules/events/operator-ledger";

function publicCode() {
  return randomBytes(18).toString("base64url");
}

function drawDistinct<T>(items: T[], count: number): T[] {
  if (!Number.isSafeInteger(count) || count < 1 || count > items.length) {
    throw new Error("EVENT_DRAW_WINNER_COUNT_INVALID");
  }
  const pool = [...items];
  for (let index = 0; index < count; index += 1) {
    const selected = index + randomInt(pool.length - index);
    [pool[index], pool[selected]] = [pool[selected]!, pool[index]!];
  }
  return pool.slice(0, count);
}

type QueueContextBase = Prisma.EventQueueGetPayload<{
  include: { occurrence: true; occurrencePrize: true };
}>;
type QueueContext = QueueContextBase & {
  occurrence: NonNullable<QueueContextBase["occurrence"]>;
  occurrencePrize: NonNullable<QueueContextBase["occurrencePrize"]>;
};

async function loadQueue(tx: Prisma.TransactionClient, queueId: string): Promise<QueueContext> {
  const queue = await tx.eventQueue.findUnique({
    where: { id: queueId },
    include: { occurrence: true, occurrencePrize: true },
  });
  if (!queue || !queue.occurrence || !queue.occurrencePrize || queue.occurrence.eventId !== queue.eventId || queue.occurrencePrize.occurrenceId !== queue.occurrenceId) throw new Error("EVENT_QUEUE_NOT_FOUND");
  return queue as QueueContext;
}

async function openGroup(tx: Prisma.TransactionClient, queue: QueueContext) {
  const existing = await tx.eventGroup.findFirst({
    where: { queueId: queue.id, status: "OPEN" },
  });
  if (existing) return existing;

  const snapshot = {
    eventId: queue.eventId,
    occurrenceId: queue.occurrenceId,
    occurrencePrizeId: queue.occurrencePrizeId,
    prize: {
      name: queue.occurrencePrize.name,
      type: queue.occurrencePrize.prizeType,
      fundingSource: queue.occurrencePrize.fundingSource,
      declaredValueCents: queue.occurrencePrize.declaredValueCents,
      redemptionInstructions: queue.occurrencePrize.redemptionInstructions,
    },
    participation: {
      mode: queue.participationMode,
      queueOrigin: queue.queueOrigin,
      paidPriceCents: queue.paidPriceCents,
    },
    group: {
      targetGroupSize: queue.targetGroupSize,
      winnersPerGroup: queue.winnersPerGroup,
      ruleVersion: queue.ruleVersion,
    },
  };

  const group = await tx.eventGroup.create({
    data: {
      queueId: queue.id,
      sequence: queue.nextGroupSequence,
      targetGroupSize: queue.targetGroupSize,
      winnersPerGroup: queue.winnersPerGroup,
      participationMode: queue.participationMode,
      paidPriceCents: queue.paidPriceCents,
      ruleVersion: queue.ruleVersion,
      ruleSnapshot: snapshot,
    },
  });
  await tx.eventQueue.update({
    where: { id: queue.id },
    data: { nextGroupSequence: { increment: 1 } },
  });
  return group;
}

async function drawOpenGroup(
  tx: Prisma.TransactionClient,
  input: { queue: QueueContext; groupId: string; trigger: "AUTOMATIC" | "MANUAL"; actorId: string | null; idempotencyKey?: string },
) {
  const group = await tx.eventGroup.findFirst({
    where: { id: input.groupId, queueId: input.queue.id, status: "OPEN" },
  });
  if (!group) throw new Error("EVENT_GROUP_NOT_OPEN");

  const eligible = await tx.eventCoupon.findMany({
    where: { groupId: group.id, queueId: input.queue.id, origin: input.queue.queueOrigin, status: "ELIGIBLE" },
    select: { id: true, publicCode: true },
    orderBy: { createdAt: "asc" },
  });
  if (eligible.length !== group.eligibleCount) {
    await tx.eventAuditEvent.create({
      data: {
        actorId: input.actorId,
        action: "EVENT_GROUP_COUNTER_DIVERGENCE",
        entityType: "EventGroup",
        entityId: group.id,
        metadata: { recordedCount: group.eligibleCount, databaseEligibleCount: eligible.length, source: "event-draw" },
      },
    });
    throw new Error("EVENT_GROUP_COUNTER_DIVERGENCE");
  }
  if (eligible.length === 0) throw new Error("EVENT_GROUP_HAS_NO_ELIGIBLE_COUPONS");
  if (eligible.length < group.winnersPerGroup) throw new Error("EVENT_GROUP_NOT_ENOUGH_WINNERS");

  const winners = drawDistinct(eligible, group.winnersPerGroup);
  const winnerIds = winners.map((winner) => winner.id);
  const marked = await tx.eventCoupon.updateMany({
    where: { id: { in: winnerIds }, groupId: group.id, queueId: input.queue.id, origin: input.queue.queueOrigin, status: "ELIGIBLE" },
    data: { status: "WINNER" },
  });
  if (marked.count !== winnerIds.length) throw new Error("EVENT_DRAW_WINNER_INVARIANT");

  const snapshot = group.ruleSnapshot as {
    prize?: { declaredValueCents?: number | null };
  };
  const prizeValueCents = snapshot.prize?.declaredValueCents ?? null;
  const drawnAt = new Date();
  const result = await tx.eventDrawResult.create({
    data: {
      groupId: group.id,
      eligibleCount: eligible.length,
      prizeValueCents,
      drawnAt,
      trigger: input.trigger,
      actorId: input.actorId,
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      winners: winners.map((winner, index) => ({
        position: index + 1,
        couponId: winner.id,
        publicCode: winner.publicCode,
      })),
    },
  });

  await tx.eventPrizeAward.createMany({
    data: winners.map((winner) => ({
      drawResultId: result.id,
      couponId: winner.id,
      occurrenceId: input.queue.occurrenceId,
      occurrencePrizeId: input.queue.occurrencePrizeId,
      drawnAt,
      expiresAt: new Date(drawnAt.getTime() + 7 * 24 * 60 * 60 * 1000),
    })),
  });

  await tx.eventGroup.update({
    where: { id: group.id },
    data: { status: "DRAWN", closedAt: new Date() },
  });

  await blockOperatorsWithCashDebtsForClosedGroup(tx, {
    groupId: group.id,
    occurrenceId: input.queue.occurrenceId,
    actorId: input.actorId,
  });

  const latestQueue = await tx.eventQueue.findUniqueOrThrow({ where: { id: input.queue.id } });
  if (latestQueue.status === "ACTIVE" && input.queue.occurrence.status === "ACTIVE") {
    const refreshed = await loadQueue(tx, latestQueue.id);
    await openGroup(tx, refreshed);
  }

  return { result, eligibleCount: eligible.length, winners };
}

async function issueEligibleCoupon(input: {
  eventId: string;
  occurrencePrizeId: string;
  issuedByUserId: string;
  idempotencyKey: string;
  origin: "FREE";
  occurrenceId: string;
}) {
  if (!input.eventId.trim() || !input.occurrenceId.trim() || !input.occurrencePrizeId.trim() || !input.issuedByUserId.trim()
    || input.idempotencyKey.length < 16 || input.idempotencyKey.length > 200) {
    throw new Error("EVENT_COUPON_INPUT_INVALID");
  }

  try {
    return await eventsPrisma.$transaction(async (tx) => {
    const assignment = await tx.eventOperator.findFirst({
      where: { userId: input.issuedByUserId, active: true, eventId: input.eventId },
      select: { eventId: true },
    });
    if (!assignment) throw new Error("EVENT_OPERATOR_FORBIDDEN");

    const actor = await tx.eventUser.findUnique({
      where: { id: input.issuedByUserId },
      select: { id: true, role: true, status: true, mustChangePassword: true },
    });
    if (!actor || actor.role !== "OPERATOR" || actor.status !== "ACTIVE" || actor.mustChangePassword) {
      throw new Error("EVENT_OPERATOR_FORBIDDEN");
    }

    await tx.$queryRaw`SELECT "id" FROM "EventQueue"
      WHERE "eventId" = ${input.eventId} AND "occurrenceId" = ${input.occurrenceId} AND "occurrencePrizeId" = ${input.occurrencePrizeId} AND "queueOrigin" = 'FREE'
      FOR UPDATE`;

    const queueRecord = await tx.eventQueue.findFirst({
      where: { eventId: input.eventId, occurrenceId: input.occurrenceId, occurrencePrizeId: input.occurrencePrizeId, queueOrigin: "FREE" },
      select: { id: true },
    });
    if (!queueRecord) throw new Error("EVENT_QUEUE_NOT_FOUND");
    const queue = await loadQueue(tx, queueRecord.id);

    const previous = await tx.eventCoupon.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (previous) {
      if (previous.eventId !== input.eventId || previous.occurrenceId !== input.occurrenceId || previous.occurrencePrizeId !== input.occurrencePrizeId
        || previous.issuedByUserId !== input.issuedByUserId || previous.origin !== input.origin) {
        throw new Error("EVENT_COUPON_IDEMPOTENCY_CONFLICT");
      }
      return { coupon: previous, group: await tx.eventGroup.findUniqueOrThrow({ where: { id: previous.groupId } }), draw: null, replayed: true };
    }

    const now = new Date();
    if (queue.occurrence.status !== "ACTIVE" || queue.occurrencePrize.status !== "ACTIVE" || queue.status !== "ACTIVE") {
      throw new Error("EVENT_QUEUE_INACTIVE");
    }
    if ((queue.occurrence.startsAt && queue.occurrence.startsAt > now) || (queue.occurrence.endsAt && queue.occurrence.endsAt <= now)) {
      throw new Error("EVENT_OUTSIDE_SCHEDULE");
    }

    if (queue.queueOrigin !== "FREE" || !["FREE_ONLY", "PAID_AND_FREE"].includes(queue.participationMode)) {
      throw new Error("EVENT_FREE_PARTICIPATION_NOT_ALLOWED");
    }
    const queueContext = queue;
    const group = await openGroup(tx, queueContext);
    const actualCount = await tx.eventCoupon.count({
      where: { groupId: group.id, queueId: queue.id, origin: "FREE", status: "ELIGIBLE" },
    });
    if (actualCount !== group.eligibleCount) {
      await tx.eventAuditEvent.create({
        data: {
          actorId: actor.id,
          action: "EVENT_GROUP_COUNTER_DIVERGENCE",
          entityType: "EventGroup",
          entityId: group.id,
          metadata: { recordedCount: group.eligibleCount, databaseEligibleCount: actualCount, source: "event-coupon-issuance" },
        },
      });
      throw new Error("EVENT_GROUP_COUNTER_DIVERGENCE");
    }
    if (actualCount >= group.targetGroupSize) throw new Error("EVENT_GROUP_REQUIRES_DRAW");

    const coupon = await tx.eventCoupon.create({
      data: {
        eventId: input.eventId,
        occurrenceId: input.occurrenceId,
        occurrencePrizeId: queue.occurrencePrizeId,
        prizeId: queue.occurrencePrize.sourcePrizeId,
        queueId: queue.id,
        groupId: group.id,
        issuedByUserId: actor.id,
        publicCode: publicCode(),
        idempotencyKey: input.idempotencyKey,
        origin: "FREE",
        status: "ELIGIBLE",
        paidPriceCents: null,
        paymentReference: null,
        eligibleAt: now,
      },
    });

    const eligibleCount = actualCount + 1;
    const updatedGroup = await tx.eventGroup.update({
      where: { id: group.id },
      data: { eligibleCount },
    });

    const draw = eligibleCount === group.targetGroupSize
      ? await drawOpenGroup(tx, { queue: queueContext, groupId: group.id, trigger: "AUTOMATIC", actorId: null })
      : null;
    const finalGroup = draw
      ? await tx.eventGroup.findUniqueOrThrow({ where: { id: group.id } })
      : updatedGroup;

    return {
      coupon,
      group: finalGroup,
      draw,
      replayed: false,
    };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 15_000, timeout: 30_000 });
  } catch (error) {
    if (error instanceof Error && error.message === "EVENT_GROUP_COUNTER_DIVERGENCE") {
      await eventsPrisma.eventAuditEvent.create({
        data: {
          actorId: input.issuedByUserId,
          action: "EVENT_GROUP_COUNTER_DIVERGENCE",
          entityType: "EventGroup",
          metadata: { eventId: input.eventId, occurrenceId: input.occurrenceId, occurrencePrizeId: input.occurrencePrizeId, source: "event-coupon-issuance" },
        },
      });
    }
    throw error;
  }
}

export function issueFreeEventCoupon(input: {
  eventId: string;
  occurrenceId: string;
  occurrencePrizeId: string;
  issuedByUserId: string;
  idempotencyKey: string;
}) {
  return issueEligibleCoupon({ ...input, origin: "FREE" });
}

export async function closeEventQueueGroupManually(input: {
  eventId: string;
  occurrenceId: string;
  occurrencePrizeId: string;
  queueOrigin: "FREE" | "PAID";
  actorId: string;
  idempotencyKey: string;
}) {
  if (input.idempotencyKey.length < 16 || input.idempotencyKey.length > 200) throw new Error("EVENT_DRAW_IDEMPOTENCY_KEY_INVALID");
  try {
    return await eventsPrisma.$transaction(async (tx) => {
    const queue = await tx.eventQueue.findFirst({
      where: { eventId: input.eventId, occurrenceId: input.occurrenceId, occurrencePrizeId: input.occurrencePrizeId, queueOrigin: input.queueOrigin },
      select: { id: true },
    });
    if (!queue) throw new Error("EVENT_QUEUE_NOT_FOUND");
    await tx.$queryRaw`SELECT "id" FROM "EventQueue" WHERE "id" = ${queue.id} FOR UPDATE`;
    const previous = await tx.eventDrawResult.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { group: { include: { queue: true } } },
    });
    if (previous) {
      const queue = previous.group.queue;
      if (previous.actorId !== input.actorId || queue.eventId !== input.eventId
        || queue.occurrenceId !== input.occurrenceId || queue.occurrencePrizeId !== input.occurrencePrizeId || queue.queueOrigin !== input.queueOrigin
        || previous.trigger !== "MANUAL") throw new Error("EVENT_DRAW_IDEMPOTENCY_CONFLICT");
      const storedWinners = previous.winners as Array<{ couponId: string; publicCode: string }>;
      return {
        result: previous,
        eligibleCount: previous.eligibleCount,
        winners: storedWinners.map((winner) => ({ id: winner.couponId, publicCode: winner.publicCode })),
        replayed: true,
      };
    }
    const currentQueue = await loadQueue(tx, queue.id);
    const group = await tx.eventGroup.findFirst({
      where: { queueId: queue.id, status: "OPEN" },
    });
    if (!group) throw new Error("EVENT_GROUP_NOT_OPEN");
    const draw = await drawOpenGroup(tx, {
      queue: currentQueue,
      groupId: group.id,
      trigger: "MANUAL",
      actorId: input.actorId,
      idempotencyKey: input.idempotencyKey,
    });
    await tx.eventAuditEvent.create({
      data: {
        actorId: input.actorId,
        action: "EVENT_GROUP_CLOSED_MANUALLY",
        entityType: "EventGroup",
        entityId: group.id,
        metadata: { eventId: input.eventId, occurrenceId: input.occurrenceId, occurrencePrizeId: input.occurrencePrizeId, queueOrigin: input.queueOrigin, eligibleCount: draw.eligibleCount },
      },
    });
    return { ...draw, replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 15_000, timeout: 30_000 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002"
      && "meta" in error && JSON.stringify(error.meta).includes("idempotencyKey")) {
      throw new Error("EVENT_DRAW_IDEMPOTENCY_CONFLICT");
    }
    if (error instanceof Error && error.message === "EVENT_GROUP_COUNTER_DIVERGENCE") {
      await eventsPrisma.eventAuditEvent.create({
        data: {
          actorId: input.actorId,
          action: "EVENT_GROUP_COUNTER_DIVERGENCE",
          entityType: "EventGroup",
          metadata: { eventId: input.eventId, occurrenceId: input.occurrenceId, occurrencePrizeId: input.occurrencePrizeId, source: "event-manual-draw" },
        },
      });
    }
    throw error;
  }
}
