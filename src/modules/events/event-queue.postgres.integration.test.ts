import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eventsPrisma } from "@/lib/events/prisma";
import { closeEventQueueGroupManually, issueFreeEventCoupon } from "./event-queue";

const enabled = process.env.RUN_POSTGRES_INTEGRATION === "1";
const suite = enabled ? describe : describe.skip;

suite("PostgreSQL independent event queues", () => {
  const databaseUrl = process.env.EVENTS_DATABASE_URL ?? "";
  if (enabled) {
    if (!databaseUrl) throw new Error("EVENTS_DATABASE_URL is required for event queue integration tests");
    const parsed = new URL(databaseUrl);
    if (!["localhost", "127.0.0.1", "::1", "postgres"].includes(parsed.hostname)
      || parsed.pathname.replace(/^\//, "").split("?")[0] !== "ape_events_test") {
      throw new Error("Refusing to run event queue tests outside local ape_events_test");
    }
  }

  const suffix = randomUUID();
  const adminId = `it-event-admin-${suffix}`;
  const operatorId = `it-event-operator-${suffix}`;
  const secondOperatorId = `it-event-operator-2-${suffix}`;
  let eventId = "";
  let occurrenceId = "";
  const occurrenceIds: string[] = [];
  const prizeIds: string[] = [];
  const queueIds: string[] = [];

  async function createPrize(label: string, targetGroupSize: number) {
    const prize = await eventsPrisma.eventPrize.create({
      data: {
        eventId,
        name: label,
        prizeType: "MONETARY",
        declaredValueCents: 10000,
        participationMode: "FREE_ONLY",
        paidPriceCents: null,
        targetGroupSize,
        winnersPerGroup: 1,
      },
    });
    prizeIds.push(prize.id);
    const occurrencePrize = await eventsPrisma.eventOccurrencePrize.create({
      data: {
        occurrenceId,
        sourcePrizeId: prize.id,
        name: prize.name,
        prizeType: prize.prizeType,
        fundingSource: prize.fundingSource,
        declaredValueCents: prize.declaredValueCents,
        participationMode: "FREE_ONLY",
        targetGroupSize,
        winnersPerGroup: 1,
      },
    });
    const queue = await eventsPrisma.eventQueue.create({
      data: {
        eventId,
        occurrenceId,
        occurrencePrizeId: occurrencePrize.id,
        status: "ACTIVE",
        participationMode: "FREE_ONLY",
        queueOrigin: "FREE",
        paidPriceCents: null,
        targetGroupSize,
        winnersPerGroup: 1,
      },
    });
    queueIds.push(queue.id);
    return { prize, queue };
  }

  async function issue(prizeId: string, key: string) {
    const snapshot = await eventsPrisma.eventOccurrencePrize.findFirstOrThrow({ where: { occurrenceId, sourcePrizeId: prizeId }, select: { id: true } });
    return issueFreeEventCoupon({ eventId, occurrenceId, occurrencePrizeId: snapshot.id, issuedByUserId: operatorId, idempotencyKey: `it-event-${suffix}-${key}` });
  }

  async function issueInOccurrence(prizeId: string, targetOccurrenceId: string, key: string) {
    const snapshot = await eventsPrisma.eventOccurrencePrize.findFirstOrThrow({ where: { occurrenceId: targetOccurrenceId, sourcePrizeId: prizeId }, select: { id: true } });
    return issueFreeEventCoupon({ eventId, occurrenceId: targetOccurrenceId, occurrencePrizeId: snapshot.id, issuedByUserId: operatorId, idempotencyKey: `it-event-${suffix}-${key}` });
  }

  beforeAll(async () => {
    await eventsPrisma.$connect();
    await eventsPrisma.eventUser.create({
      data: { id: adminId, username: adminId, passwordHash: "integration-test", role: "ADMIN" },
    });
    await eventsPrisma.eventUser.create({
      data: { id: operatorId, username: operatorId, passwordHash: "integration-test", role: "OPERATOR" },
    });
    await eventsPrisma.eventUser.create({
      data: { id: secondOperatorId, username: secondOperatorId, passwordHash: "integration-test", role: "OPERATOR" },
    });
    const event = await eventsPrisma.event.create({
      data: { name: `Event queue integration ${suffix}`, createdById: adminId },
    });
    eventId = event.id;
    const occurrence = await eventsPrisma.eventOccurrence.create({ data: { eventId, name: event.name, mode: "FREE", status: "ACTIVE", createdById: adminId } });
    occurrenceId = occurrence.id;
    occurrenceIds.push(occurrence.id);
    await eventsPrisma.eventOperator.createMany({ data: [{ eventId, userId: operatorId }, { eventId, userId: secondOperatorId }] });
  });

  afterAll(async () => {
    if (eventId) {
      await eventsPrisma.eventPrizeAward.deleteMany({ where: { occurrenceId: { in: occurrenceIds } } });
      await eventsPrisma.eventCoupon.deleteMany({ where: { eventId } });
      const groups = await eventsPrisma.eventGroup.findMany({ where: { queueId: { in: queueIds } }, select: { id: true } });
      if (groups.length) await eventsPrisma.eventDrawResult.deleteMany({ where: { groupId: { in: groups.map((group) => group.id) } } });
      await eventsPrisma.eventGroup.deleteMany({ where: { queueId: { in: queueIds } } });
      await eventsPrisma.eventQueue.deleteMany({ where: { id: { in: queueIds } } });
      await eventsPrisma.eventOccurrencePrize.deleteMany({ where: { occurrenceId: { in: occurrenceIds } } });
      await eventsPrisma.eventPrize.deleteMany({ where: { id: { in: prizeIds } } });
      await eventsPrisma.eventOperator.deleteMany({ where: { eventId } });
      await eventsPrisma.eventOccurrence.deleteMany({ where: { id: { in: occurrenceIds } } });
      await eventsPrisma.event.deleteMany({ where: { id: eventId } });
    }
    // Remove only test-owned audit records before deleting disposable actor users.
    await eventsPrisma.eventAuditEvent.deleteMany({ where: { actorId: { in: [adminId, operatorId, secondOperatorId] } } });
    await eventsPrisma.eventUser.deleteMany({ where: { id: { in: [adminId, operatorId, secondOperatorId] } } });
    await eventsPrisma.$disconnect();
  });

  it("draws automatically at the exact eligible target and opens the next group atomically", async () => {
    const { prize, queue } = await createPrize("Automatic draw", 2);
    const first = await issue(prize.id, "automatic-1");
    expect(first.group.sequence).toBe(1);
    expect(first.group.status).toBe("OPEN");
    expect(first.draw).toBeNull();

    const second = await issue(prize.id, "automatic-2");
    expect(second.draw?.eligibleCount).toBe(2);
    expect(second.draw?.winners).toHaveLength(1);
    expect(second.group.status).toBe("DRAWN");

    const drawn = await eventsPrisma.eventGroup.findUniqueOrThrow({ where: { id: second.group.id } });
    const next = await eventsPrisma.eventGroup.findFirstOrThrow({ where: { queueId: queue.id, status: "OPEN" } });
    const result = await eventsPrisma.eventDrawResult.findUniqueOrThrow({ where: { groupId: drawn.id } });
    expect(drawn.status).toBe("DRAWN");
    expect(result.trigger).toBe("AUTOMATIC");
    expect(next.sequence).toBe(2);
    expect(await eventsPrisma.eventCoupon.count({ where: { groupId: drawn.id, status: "WINNER" } })).toBe(1);
    const winnerCouponId = second.draw!.winners[0]!.id;
    const award = await eventsPrisma.eventPrizeAward.findUniqueOrThrow({ where: { couponId: winnerCouponId } });
    expect(award.drawResultId).toBe(result.id);
    expect(award.occurrenceId).toBe(occurrenceId);
    expect(award.occurrencePrizeId).toBe((await eventsPrisma.eventQueue.findUniqueOrThrow({ where: { id: queue.id } })).occurrencePrizeId);
    expect(award.status).toBe("PENDING");
    expect(award.expiresAt.getTime() - award.drawnAt.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("replays the same idempotency key without duplicating a coupon", async () => {
    const { prize } = await createPrize("Idempotency", 5);
    const first = await issue(prize.id, "idempotent");
    const replay = await issue(prize.id, "idempotent");
    expect(first.coupon.id).toBe(replay.coupon.id);
    expect(replay.replayed).toBe(true);
    expect(await eventsPrisma.eventCoupon.count({ where: { prizeId: prize.id } })).toBe(1);
  });

  it("keeps FREE and PAID queues, groups, and coupon origins structurally isolated", async () => {
    const { prize, queue: freeQueue } = await createPrize("Mixed participation", 5);
    const snapshot = await eventsPrisma.eventOccurrencePrize.findFirstOrThrow({
      where: { occurrenceId, sourcePrizeId: prize.id },
    });
    await eventsPrisma.eventPrize.update({
      where: { id: prize.id },
      data: { participationMode: "PAID_AND_FREE", paidPriceCents: 500 },
    });
    await eventsPrisma.eventOccurrencePrize.update({
      where: { id: snapshot.id },
      data: { participationMode: "PAID_AND_FREE", paidPriceCents: 500 },
    });
    await eventsPrisma.eventQueue.update({
      where: { id: freeQueue.id },
      data: { participationMode: "PAID_AND_FREE", targetGroupSize: 1 },
    });
    const paidQueue = await eventsPrisma.eventQueue.create({
      data: {
        eventId, occurrenceId, occurrencePrizeId: snapshot.id,
        status: "ACTIVE", participationMode: "PAID_AND_FREE", queueOrigin: "PAID",
        paidPriceCents: 500, targetGroupSize: 5, winnersPerGroup: 1,
      },
    });
    queueIds.push(paidQueue.id);

    const freeCoupon = await issue(prize.id, "mixed-free");
    expect(freeCoupon.coupon.origin).toBe("FREE");
    expect(freeCoupon.coupon.queueId).toBe(freeQueue.id);
    expect(freeCoupon.draw?.winners).toHaveLength(1);
    expect(freeCoupon.draw?.winners[0]?.id).toBe(freeCoupon.coupon.id);
    const paidGroup = await eventsPrisma.eventGroup.create({
      data: {
        queueId: paidQueue.id, sequence: 1, targetGroupSize: 5, winnersPerGroup: 1,
        participationMode: "PAID_AND_FREE", paidPriceCents: 500, ruleVersion: 1,
        ruleSnapshot: { queueOrigin: "PAID" },
      },
    });
    await expect(eventsPrisma.eventCoupon.update({
      where: { id: freeCoupon.coupon.id },
      data: { queueId: paidQueue.id, groupId: paidGroup.id },
    })).rejects.toMatchObject({ code: "P2003" });
    expect(await eventsPrisma.eventCoupon.count({ where: { queueId: freeQueue.id, origin: "FREE" } })).toBe(1);
    expect(await eventsPrisma.eventCoupon.count({ where: { queueId: paidQueue.id } })).toBe(0);
    expect(await eventsPrisma.eventGroup.count({ where: { queueId: freeQueue.id, status: "DRAWN" } })).toBe(1);
    expect(await eventsPrisma.eventGroup.count({ where: { queueId: paidQueue.id, status: "OPEN", eligibleCount: 0 } })).toBe(1);
    expect(await eventsPrisma.eventCoupon.count({ where: { queueId: paidQueue.id, origin: "PAID" } })).toBe(0);

    await expect(eventsPrisma.eventPayment.create({
      data: {
        eventId, prizeId: prize.id, queueId: freeQueue.id, occurrenceId,
        occurrencePrizeId: snapshot.id, issuedByUserId: operatorId, amountCents: 500,
        idempotencyKey: `it-event-payment-${suffix}-free-queue`,
        externalReference: `it-event-payment-ref-${suffix}-free-queue`,
      },
    })).rejects.toMatchObject({ code: "P2003" });
  });

  it("does not find a paid-only queue during free coupon issuance", async () => {
    const prize = await eventsPrisma.eventPrize.create({
      data: {
        eventId, name: "Paid only", prizeType: "MONETARY", declaredValueCents: 10000,
        participationMode: "PAID_ONLY", paidPriceCents: 500, targetGroupSize: 5, winnersPerGroup: 1,
      },
    });
    prizeIds.push(prize.id);
    const snapshot = await eventsPrisma.eventOccurrencePrize.create({
      data: {
        occurrenceId, sourcePrizeId: prize.id, name: prize.name, prizeType: prize.prizeType,
        declaredValueCents: prize.declaredValueCents, participationMode: "PAID_ONLY",
        paidPriceCents: 500, targetGroupSize: 5, winnersPerGroup: 1,
      },
    });
    const paidQueue = await eventsPrisma.eventQueue.create({
      data: {
        eventId, occurrenceId, occurrencePrizeId: snapshot.id,
        status: "ACTIVE", participationMode: "PAID_ONLY", queueOrigin: "PAID",
        paidPriceCents: 500, targetGroupSize: 5, winnersPerGroup: 1,
      },
    });
    queueIds.push(paidQueue.id);
    await expect(eventsPrisma.eventQueue.create({
      data: {
        eventId, occurrenceId, occurrencePrizeId: snapshot.id,
        status: "ACTIVE", participationMode: "PAID_ONLY", queueOrigin: "FREE",
        paidPriceCents: null, targetGroupSize: 5, winnersPerGroup: 1,
      },
    })).rejects.toThrow();
    await expect(issueFreeEventCoupon({
      eventId, occurrenceId, occurrencePrizeId: snapshot.id, issuedByUserId: operatorId,
      idempotencyKey: `it-event-${suffix}-paid-only-free-attempt`,
    })).rejects.toThrow("EVENT_QUEUE_NOT_FOUND");
    expect(await eventsPrisma.eventCoupon.count({ where: { queueId: paidQueue.id } })).toBe(0);
  });

  it("manually draws all real eligible coupons below the target", async () => {
    const { prize, queue } = await createPrize("Manual draw", 5);
    await issue(prize.id, "manual-1");
    await issue(prize.id, "manual-2");
    const idempotencyKey = `it-manual-draw-${suffix}-${randomUUID()}`;
    const occurrencePrize = await eventsPrisma.eventOccurrencePrize.findFirstOrThrow({
      where: { occurrenceId, sourcePrizeId: prize.id },
      select: { id: true },
    });
    const outcome = await closeEventQueueGroupManually({ eventId, occurrenceId, occurrencePrizeId: occurrencePrize.id, queueOrigin: "FREE", actorId: adminId, idempotencyKey });
    expect(outcome.eligibleCount).toBe(2);
    expect(outcome.winners).toHaveLength(1);
    expect(outcome.replayed).toBe(false);
    const replay = await closeEventQueueGroupManually({ eventId, occurrenceId, occurrencePrizeId: occurrencePrize.id, queueOrigin: "FREE", actorId: adminId, idempotencyKey });
    expect(replay.replayed).toBe(true);
    expect(replay.result.id).toBe(outcome.result.id);
    expect(replay.winners).toEqual(outcome.winners);
    await expect(closeEventQueueGroupManually({ eventId, occurrenceId, occurrencePrizeId: occurrencePrize.id, queueOrigin: "FREE", actorId: secondOperatorId, idempotencyKey }))
      .rejects.toThrow("EVENT_DRAW_IDEMPOTENCY_CONFLICT");
    const result = await eventsPrisma.eventDrawResult.findUniqueOrThrow({ where: { groupId: outcome.result.groupId } });
    expect(result.trigger).toBe("MANUAL");
    expect(await eventsPrisma.eventCoupon.count({ where: { queueId: queue.id, status: "WINNER" } })).toBe(1);
    expect(await eventsPrisma.eventGroup.count({ where: { queueId: queue.id, status: "OPEN" } })).toBe(1);
  });

  it("attributes coupons to the individual terminal user in a multi-user event", async () => {
    const { prize } = await createPrize("Per-terminal attribution", 5);
    const result = await issueFreeEventCoupon({
      eventId,
      occurrenceId,
      occurrencePrizeId: (await eventsPrisma.eventOccurrencePrize.findFirstOrThrow({ where: { occurrenceId, sourcePrizeId: prize.id }, select: { id: true } })).id,
      issuedByUserId: secondOperatorId,
      idempotencyKey: "it-event-" + suffix + "-second-terminal",
    });
    expect(result.coupon.issuedByUserId).toBe(secondOperatorId);
    expect(await eventsPrisma.eventOperator.count({ where: { eventId, active: true } })).toBe(2);
  });

  it("keeps an occurrence snapshot and its queue unchanged when the reusable prize template is edited", async () => {
    const { prize, queue } = await createPrize("Immutable occurrence snapshot", 5);
    const snapshotBefore = await eventsPrisma.eventOccurrencePrize.findFirstOrThrow({ where: { occurrenceId, sourcePrizeId: prize.id } });
    const queueBefore = await eventsPrisma.eventQueue.findUniqueOrThrow({ where: { id: queue.id } });
    await eventsPrisma.eventPrize.update({ where: { id: prize.id }, data: { name: "Template edited for future occasions", targetGroupSize: 9, ruleVersion: { increment: 1 } } });
    const snapshotAfter = await eventsPrisma.eventOccurrencePrize.findUniqueOrThrow({ where: { id: snapshotBefore.id } });
    const queueAfter = await eventsPrisma.eventQueue.findUniqueOrThrow({ where: { id: queue.id } });
    expect(snapshotAfter.name).toBe(snapshotBefore.name);
    expect(snapshotAfter.targetGroupSize).toBe(snapshotBefore.targetGroupSize);
    expect(queueAfter.targetGroupSize).toBe(queueBefore.targetGroupSize);
    expect(queueAfter.ruleVersion).toBe(queueBefore.ruleVersion);
    expect((await eventsPrisma.eventPrize.findUniqueOrThrow({ where: { id: prize.id } })).name).toBe("Template edited for future occasions");
  });
  it("processes different prize queues independently", async () => {
    const first = await createPrize("Independent one", 3);
    const second = await createPrize("Independent two", 3);
    const [a, b] = await Promise.all([
      issue(first.prize.id, "independent-1"),
      issue(second.prize.id, "independent-2"),
    ]);
    expect(a.group.sequence).toBe(1);
    expect(b.group.sequence).toBe(1);
    expect(a.group.queueId).not.toBe(b.group.queueId);
  });

  it("rejects coupons whose queue and occurrence prize snapshot do not match", async () => {
    const first = await createPrize("Queue ownership one", 5);
    const second = await createPrize("Queue ownership two", 5);
    const issued = await issue(first.prize.id, "queue-snapshot-mismatch");
    const secondSnapshot = await eventsPrisma.eventOccurrencePrize.findFirstOrThrow({
      where: { occurrenceId, sourcePrizeId: second.prize.id },
      select: { id: true },
    });

    await expect(eventsPrisma.eventCoupon.update({
      where: { id: issued.coupon.id },
      data: { prizeId: second.prize.id, occurrencePrizeId: secondSnapshot.id },
    })).rejects.toMatchObject({ code: "P2003" });
  });

  it("isolates the same reusable prize across separate event occurrences", async () => {
    const { prize } = await createPrize("Reusable occurrence prize", 5);
    const secondOccurrence = await eventsPrisma.eventOccurrence.create({
      data: {
        eventId,
        name: "Second occurrence",
        mode: "FREE",
        status: "ACTIVE",
        createdById: adminId,
      },
    });
    occurrenceIds.push(secondOccurrence.id);
    const secondSnapshot = await eventsPrisma.eventOccurrencePrize.create({
      data: {
        occurrenceId: secondOccurrence.id,
        sourcePrizeId: prize.id,
        name: prize.name,
        prizeType: prize.prizeType,
        fundingSource: prize.fundingSource,
        declaredValueCents: prize.declaredValueCents,
        participationMode: prize.participationMode,
        paidPriceCents: prize.paidPriceCents,
        targetGroupSize: prize.targetGroupSize,
        winnersPerGroup: prize.winnersPerGroup,
        ruleVersion: prize.ruleVersion,
      },
    });
    const secondQueue = await eventsPrisma.eventQueue.create({
      data: {
        eventId,
        occurrenceId: secondOccurrence.id,
        occurrencePrizeId: secondSnapshot.id,
        status: "ACTIVE",
        participationMode: secondSnapshot.participationMode,
        queueOrigin: "FREE",
        paidPriceCents: secondSnapshot.paidPriceCents,
        targetGroupSize: secondSnapshot.targetGroupSize,
        winnersPerGroup: secondSnapshot.winnersPerGroup,
        ruleVersion: secondSnapshot.ruleVersion,
      },
    });
    queueIds.push(secondQueue.id);

    const [firstCoupon, secondCoupon] = await Promise.all([
      issueInOccurrence(prize.id, occurrenceId, "occurrence-one"),
      issueInOccurrence(prize.id, secondOccurrence.id, "occurrence-two"),
    ]);

    expect(firstCoupon.coupon.occurrenceId).toBe(occurrenceId);
    expect(secondCoupon.coupon.occurrenceId).toBe(secondOccurrence.id);
    expect(firstCoupon.coupon.queueId).not.toBe(secondCoupon.coupon.queueId);
    expect(firstCoupon.group.id).not.toBe(secondCoupon.group.id);
    expect(await eventsPrisma.eventCoupon.count({ where: { queueId: firstCoupon.coupon.queueId } })).toBe(1);
    expect(await eventsPrisma.eventCoupon.count({ where: { queueId: secondCoupon.coupon.queueId } })).toBe(1);
    expect(await eventsPrisma.eventOperator.count({ where: { eventId, active: true } })).toBe(2);
  });
});
