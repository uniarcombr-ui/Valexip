import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authPrisma } from "@/lib/auth/session";
import {
  issueCoupon,
  reconcileGlobalCouponQueueCounter,
  updateGlobalCouponDrawConfig,
} from "./issue-coupon";

const enabled = process.env.RUN_POSTGRES_INTEGRATION === "1";
const suite = enabled ? describe : describe.skip;

suite("PostgreSQL global coupon draw queue", () => {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (enabled) {
    if (!databaseUrl) throw new Error("DATABASE_URL is required for coupon queue integration tests");
    const parsed = new URL(databaseUrl);
    if (!["localhost", "127.0.0.1", "::1", "postgres"].includes(parsed.hostname)
      || parsed.pathname.replace(/^\//, "").split("?")[0] !== "meuvalepix_test") {
      throw new Error("Refusing to run coupon queue tests outside local meuvalepix_test");
    }
  }

  const suffix = randomUUID();
  const storeIds: string[] = [];
  const userIds: string[] = [];
  let previousConfig: {
    batchSize: number; winnersPerBatch: number; version: number; updatedById: string | null;
  } | null | undefined;
  let previousQueue: {
    id: string; storeId: string | null; currentBatchId: string | null;
    currentBatchSequence: number; currentBatchCount: number; nextBatchSequence: number;
  } | null | undefined;
  let previousGlobalBatchIds: string[] = [];

  async function createStore(label: string, rate = 1000) {
    const adminId = `it-global-admin-${suffix}-${label}`;
    const cashierId = `it-global-cashier-${suffix}-${label}`;
    userIds.push(adminId, cashierId);
    await authPrisma.user.create({
      data: { id: adminId, username: adminId, passwordHash: "integration-test", role: "STORE_ADMIN" },
    });
    const store = await authPrisma.store.create({
      data: { name: `Global Queue ${label} ${suffix}`, adminUserId: adminId, commissionRateBasisPoints: rate, prizePixEnabled: true, prizeGoodsEnabled: true },
    });
    storeIds.push(store.id);
    await authPrisma.user.create({
      data: { id: cashierId, username: cashierId, passwordHash: "integration-test", role: "CASHIER", storeId: store.id },
    });
    return { store, cashierId, adminId };
  }

  async function setConfig(actorId: string, batchSize: number, winnersPerBatch: number) {
    return updateGlobalCouponDrawConfig({ actorId, batchSize, winnersPerBatch });
  }

  async function prepareBatch(actorId: string, batchSize: number, winnersPerBatch: number) {
    const queue = await authPrisma.couponQueueState.findUnique({ where: { id: "global" } });
    if (queue?.currentBatchId) {
      const actualCount = await authPrisma.coupon.count({ where: { batchId: queue.currentBatchId } });
      if (actualCount > 0) await setConfig(actorId, actualCount, 1);
    }
    await setConfig(actorId, batchSize, winnersPerBatch);
    return currentGlobalBatch();
  }

  async function issue(cashierId: string, key: string, amount = 3000, prizeModality: "PIX" | "GOODS" = "PIX") {
    return issueCoupon({
      issuedById: cashierId,
      idempotencyKey: `it-global-${suffix}-${key}`,
      purchaseAmountCents: amount,
      prizeModality,
    });
  }

  async function currentGlobalBatch() {
    const queue = await authPrisma.couponQueueState.findUniqueOrThrow({ where: { id: "global" } });
    if (!queue.currentBatchId) throw new Error("Global queue has no current batch");
    const batch = await authPrisma.couponBatch.findUniqueOrThrow({ where: { id: queue.currentBatchId } });
    return { queue, batch };
  }

  beforeAll(async () => {
    await authPrisma.$connect();
    previousConfig = await authPrisma.couponDrawConfig.findUnique({ where: { id: "global" } }).then((value) => value
      ? { batchSize: value.batchSize, winnersPerBatch: value.winnersPerBatch, version: value.version, updatedById: value.updatedById }
      : null);
    previousQueue = await authPrisma.couponQueueState.findUnique({ where: { id: "global" } }).then((value) => value
      ? {
        id: value.id, storeId: value.storeId, currentBatchId: value.currentBatchId,
        currentBatchSequence: value.currentBatchSequence, currentBatchCount: value.currentBatchCount,
        nextBatchSequence: value.nextBatchSequence,
      }
      : null);
    previousGlobalBatchIds = (await authPrisma.couponBatch.findMany({
      where: { storeId: null }, select: { id: true },
    })).map((batch) => batch.id);

    if (previousQueue?.currentBatchId || (previousQueue?.currentBatchCount ?? 0) !== 0) {
      throw new Error("Global queue must be empty before isolated integration tests");
    }
    const existingGlobalCoupons = await authPrisma.coupon.count({ where: { batch: { storeId: null } } });
    if (existingGlobalCoupons !== 0) {
      throw new Error("Global queue already contains coupons; refusing to modify shared test data");
    }
  });

  afterAll(async () => {
    const createdGlobalBatches = await authPrisma.couponBatch.findMany({
      where: { storeId: null, id: { notIn: previousGlobalBatchIds } },
      select: { id: true },
    });
    const createdBatchIds = createdGlobalBatches.map((batch) => batch.id);
    if (storeIds.length) {
      await authPrisma.coupon.deleteMany({ where: { storeId: { in: storeIds } } });
    }
    if (createdBatchIds.length) {
      await authPrisma.auditEvent.deleteMany({ where: { entityId: { in: createdBatchIds } } });
      await authPrisma.coupon.deleteMany({ where: { batchId: { in: createdBatchIds } } });
      await authPrisma.couponBatch.deleteMany({ where: { id: { in: createdBatchIds } } });
    }
    if (previousQueue === null) {
      await authPrisma.couponQueueState.deleteMany({ where: { id: "global" } });
    } else if (previousQueue) {
      await authPrisma.couponQueueState.upsert({
        where: { id: "global" },
        create: previousQueue,
        update: {
          storeId: previousQueue.storeId,
          currentBatchId: previousQueue.currentBatchId,
          currentBatchSequence: previousQueue.currentBatchSequence,
          currentBatchCount: previousQueue.currentBatchCount,
          nextBatchSequence: previousQueue.nextBatchSequence,
        },
      });
    }
    if (previousConfig === null) {
      await authPrisma.couponDrawConfig.deleteMany({ where: { id: "global" } });
    } else if (previousConfig) {
      await authPrisma.couponDrawConfig.upsert({
        where: { id: "global" },
        create: { id: "global", ...previousConfig },
        update: previousConfig,
      });
    }
    if (userIds.length) {
      await authPrisma.auditEvent.deleteMany({ where: { actorId: { in: userIds } } });
    }
    // Stores reference their administrator user, so remove test stores before users.
    if (storeIds.length) await authPrisma.store.deleteMany({ where: { id: { in: storeIds } } });
    if (userIds.length) {
      await authPrisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await authPrisma.$disconnect();
  });

  it("uses one continuous queue across stores and calculates prizes from every real member", async () => {
    const first = await createStore("shared-a", 500);
    const second = await createStore("shared-b", 1000);
    await prepareBatch(first.adminId, 4, 2);

    const amounts = [1000, 3000, 5000, 9000];
    const results = [];
    for (let index = 0; index < amounts.length; index += 1) {
      const origin = index % 2 === 0 ? first : second;
      results.push(await issue(origin.cashierId, `shared-${index}`, amounts[index]!, index % 2 === 0 ? "PIX" : "GOODS"));
    }

    const drawn = results[3]!;
    expect(drawn.batch?.status).toBe("DRAWN");
    expect(drawn.batch?.batchSize).toBe(4);
    expect(drawn.batch?.winnersPerBatch).toBe(2);
    const members = await authPrisma.coupon.findMany({
      where: { batchId: drawn.batch!.id },
      select: { storeId: true, status: true, prizeModality: true, commissionRateBasisPoints: true, platformFeeCents: true, prizeShareCents: true, storeShareCents: true },
    });
    expect(members).toHaveLength(4);
    expect(new Set(members.map((member) => member.storeId))).toEqual(new Set([first.store.id, second.store.id]));
    expect(new Set(members.map((member) => member.prizeModality))).toEqual(new Set(["PIX", "GOODS"]));
    expect(members.filter((member) => member.status === "WINNER")).toHaveLength(2);
    const platformShareTotal = members.reduce((sum, member) => sum + BigInt(member.platformFeeCents), 0n);
    const prizeShareTotal = members.reduce((sum, member) => sum + BigInt(member.prizeShareCents), 0n);
    const storeShareTotal = members.reduce((sum, member) => sum + BigInt(member.storeShareCents), 0n);
    const snapshot = await authPrisma.couponBatch.findUniqueOrThrow({ where: { id: drawn.batch!.id } });
    expect(snapshot.totalCommissionCents).toBe(platformShareTotal);
    expect(snapshot.prizePoolCents).toBe(prizeShareTotal);
    expect(snapshot.platformShareCents).toBe(platformShareTotal);
    expect(snapshot.storeShareCents).toBe(storeShareTotal);
    expect(snapshot.bankReservedCents! + BigInt(snapshot.prizePerWinnerCents!) * 2n).toBe(prizeShareTotal);
    expect(snapshot.prizeRuleVersion).toBe(3);

    const { queue, batch: next } = await currentGlobalBatch();
    expect(queue.currentBatchCount).toBe(0);
    expect(next.storeId).toBeNull();
    expect(next.batchSize).toBe(4);
  });

  it("applies an increase immediately to the currently open global batch", async () => {
    const store = await createStore("increase");
    await prepareBatch(store.adminId, 5, 2);
    const first = await issue(store.cashierId, "increase-1");
    await issue(store.cashierId, "increase-2");
    const openId = first.batch!.id;

    await setConfig(store.adminId, 7, 2);
    const { batch } = await currentGlobalBatch();
    expect(batch.id).toBe(openId);
    expect(batch.batchSize).toBe(7);

    for (let index = 0; index < 4; index += 1) await issue(store.cashierId, `increase-more-${index}`);
    expect((await currentGlobalBatch()).batch.status).toBe("OPEN");
    await issue(store.cashierId, "increase-last");
    const closed = await authPrisma.couponBatch.findUniqueOrThrow({ where: { id: openId } });
    expect(closed.status).toBe("DRAWN");
    expect(await authPrisma.coupon.count({ where: { batchId: openId } })).toBe(7);
  });

  it("decreases below the current member count and draws every existing coupon", async () => {
    const store = await createStore("decrease");
    await prepareBatch(store.adminId, 8, 2);
    const issued = [];
    for (let index = 0; index < 5; index += 1) issued.push(await issue(store.cashierId, `decrease-${index}`));
    const activeBatchId = issued[0]!.batch!.id;

    await setConfig(store.adminId, 4, 2);
    const closed = await authPrisma.couponBatch.findUniqueOrThrow({ where: { id: activeBatchId } });
    expect(closed.status).toBe("DRAWN");
    expect(closed.batchSize).toBe(5);
    expect(await authPrisma.coupon.count({ where: { batchId: activeBatchId } })).toBe(5);
    expect(await authPrisma.coupon.count({ where: { batchId: activeBatchId, status: "WINNER" } })).toBe(2);
    const { queue, batch: next } = await currentGlobalBatch();
    expect(queue.currentBatchCount).toBe(0);
    expect(next.batchSize).toBe(4);
  });

  it("handles repeated size changes without losing coupons or leaving an eligible batch open", async () => {
    const store = await createStore("repeated");
    await prepareBatch(store.adminId, 10, 2);
    for (let index = 0; index < 3; index += 1) await issue(store.cashierId, `repeated-${index}`);
    const { batch: original } = await currentGlobalBatch();

    await setConfig(store.adminId, 8, 2);
    expect((await currentGlobalBatch()).batch.id).toBe(original.id);
    await setConfig(store.adminId, 6, 2);
    expect((await currentGlobalBatch()).batch.id).toBe(original.id);
    await setConfig(store.adminId, 2, 1);

    const closed = await authPrisma.couponBatch.findUniqueOrThrow({ where: { id: original.id } });
    expect(closed.status).toBe("DRAWN");
    expect(closed.batchSize).toBe(3);
    expect(await authPrisma.coupon.count({ where: { batchId: original.id } })).toBe(3);
    expect(await authPrisma.coupon.count({ where: { batchId: original.id, status: "WINNER" } })).toBe(1);
  });

  it("audits and blocks counter divergence, then reconciles only the counter", async () => {
    const store = await createStore("divergence");
    await setConfig(store.adminId, 6, 2);
    await issue(store.cashierId, "divergence-1");
    await issue(store.cashierId, "divergence-2");
    const { queue, batch } = await currentGlobalBatch();
    await authPrisma.couponQueueState.update({
      where: { id: "global" }, data: { currentBatchCount: queue.currentBatchCount - 1 },
    });

    await expect(setConfig(store.adminId, 7, 2)).rejects.toThrow("COUPON_QUEUE_COUNTER_DIVERGENCE");
    await expect(issue(store.cashierId, "divergence-blocked")).rejects.toThrow("COUPON_QUEUE_COUNTER_DIVERGENCE");
    expect(await authPrisma.auditEvent.count({
      where: { action: "COUPON_QUEUE_COUNTER_DIVERGENCE", entityId: batch.id },
    })).toBeGreaterThanOrEqual(2);
    expect(await authPrisma.coupon.count({ where: { batchId: batch.id } })).toBe(2);

    const reconciled = await reconcileGlobalCouponQueueCounter(store.adminId);
    expect(reconciled.reconciledCount).toBe(2);
    expect(reconciled.previousCount).toBe(1);
    const queueAfter = await authPrisma.couponQueueState.findUniqueOrThrow({ where: { id: "global" } });
    expect(queueAfter.currentBatchCount).toBe(2);
    expect(await authPrisma.coupon.count({ where: { batchId: batch.id } })).toBe(2);
    expect(await authPrisma.auditEvent.count({
      where: { action: "COUPON_QUEUE_COUNTER_RECONCILED", entityId: batch.id, actorId: store.adminId },
    })).toBe(1);
    await issue(store.cashierId, "divergence-after-reconcile");
    expect((await currentGlobalBatch()).queue.currentBatchCount).toBe(3);
  });

  it("serializes concurrent issuance across stores without duplicate or omitted coupons", async () => {
    const stores = [];
    for (let index = 0; index < 5; index += 1) stores.push(await createStore(`race-${index}`));
    await prepareBatch(stores[0]!.adminId, 25, 5);
    const results = [];
    for (let offset = 0; offset < 25; offset += stores.length) {
      const wave = await Promise.all(stores.map((store, index) =>
        issue(store.cashierId, `race-${offset + index}`),
      ));
      results.push(...wave);
    }
    const coupons = results.map((result) => result.coupon);
    expect(new Set(coupons.map((coupon) => coupon.id)).size).toBe(25);
    expect(new Set(coupons.map((coupon) => coupon.publicCode)).size).toBe(25);

    const all = await authPrisma.coupon.findMany({
      where: { storeId: { in: stores.map((item) => item.store.id) } },
      select: { id: true, batchId: true },
    });
    expect(all).toHaveLength(25);
    expect(new Set(all.map((coupon) => coupon.id))).toEqual(new Set(coupons.map((coupon) => coupon.id)));
    const completedBatchId = coupons[0]!.batchId;
    expect(completedBatchId).toBeTruthy();
    expect(coupons.every((coupon) => coupon.batchId === completedBatchId)).toBe(true);
    const completedBatch = await authPrisma.couponBatch.findUniqueOrThrow({
      where: { id: completedBatchId! },
    });
    expect(completedBatch.status).toBe("DRAWN");
    expect(completedBatch.batchSize).toBe(25);
    expect(await authPrisma.coupon.count({ where: { batchId: completedBatchId! } })).toBe(25);
    const { queue, batch: nextBatch } = await currentGlobalBatch();
    expect(queue.currentBatchCount).toBe(0);
    expect(nextBatch.id).not.toBe(completedBatchId);
  });

  it("reserves the store billing counter for every coupon with a platform share", async () => {
    const store = await createStore("zero-fee", 1);
    await prepareBatch(store.adminId, 100, 1);
    const first = await issue(store.cashierId, "billing-counter-first", 100);
    expect(first.coupon.platformFeeCents).toBe(40);
    expect(first.coupon.prizeShareCents).toBe(40);
    expect(first.coupon.storeShareCents).toBe(20);
    expect((await authPrisma.store.findUniqueOrThrow({ where: { id: store.store.id } })).outstandingCouponCount).toBe(1);

    const second = await issue(store.cashierId, "billing-counter-second", 10_000);
    expect(second.coupon.platformFeeCents).toBe(4_000);
    expect(second.coupon.prizeShareCents).toBe(4_000);
    expect(second.coupon.storeShareCents).toBe(2_000);
    expect((await authPrisma.store.findUniqueOrThrow({ where: { id: store.store.id } })).outstandingCouponCount).toBe(2);
  });
});
