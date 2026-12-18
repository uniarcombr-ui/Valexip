import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eventsPrisma } from "@/lib/events/prisma";
import { confirmOperatorCashSettlement, recordPartialCashReceipt } from "./operator-ledger";

const enabled = process.env.RUN_POSTGRES_INTEGRATION === "1";
const suite = enabled ? describe : describe.skip;

suite("PostgreSQL event operator cash ledger", () => {
  const databaseUrl = process.env.EVENTS_DATABASE_URL ?? "";
  if (enabled) {
    if (!databaseUrl) throw new Error("EVENTS_DATABASE_URL is required for operator ledger integration tests");
    const parsed = new URL(databaseUrl);
    if (!["localhost", "127.0.0.1", "::1", "postgres"].includes(parsed.hostname)
      || parsed.pathname.replace(/^\//, "").split("?")[0] !== "apc_events_test") {
      throw new Error("Refusing to run operator ledger tests outside local apc_events_test");
    }
  }

  const suffix = randomUUID();
  const operatorId = `ledger-operator-${suffix}`;
  const adminId = `ledger-admin-${suffix}`;

  beforeAll(async () => {
    await eventsPrisma.$connect();
    await eventsPrisma.eventUser.create({
      data: { id: operatorId, username: operatorId, passwordHash: "integration-test", role: "OPERATOR", status: "BLOCKED", blockReason: "CASH_SETTLEMENT_PENDING" },
    });
    await eventsPrisma.eventUser.create({
      data: { id: adminId, username: adminId, passwordHash: "integration-test", role: "ADMIN" },
    });
  });

  afterAll(async () => {
    await eventsPrisma.eventOperatorLedgerEntry.deleteMany({ where: { userId: operatorId } });
    await eventsPrisma.eventUser.deleteMany({ where: { id: { in: [operatorId, adminId] } } });
    await eventsPrisma.$disconnect();
  });

  it("records partial cash separately without reducing the full debt; only full settlement releases", async () => {
    await eventsPrisma.eventOperatorLedgerEntry.create({ data: { userId: operatorId, entryType: "CASH_RECEIPT_DEBT", amountCents: 10000, idempotencyKey: `ledger-debt-partial-${suffix}` } });
    const partial = await recordPartialCashReceipt({ userId: operatorId, confirmedByUserId: adminId, amountCents: 4000, idempotencyKey: `ledger-partial-receipt-${suffix}` });
    expect(partial.outstandingCents).toBe(10000);
    expect((await eventsPrisma.eventUser.findUniqueOrThrow({ where: { id: operatorId } })).status).toBe("BLOCKED");
    await expect(confirmOperatorCashSettlement({ userId: operatorId, confirmedByUserId: adminId, amountCents: 6000, idempotencyKey: `ledger-not-full-${suffix}` })).rejects.toThrow("EVENT_OPERATOR_LEDGER_SETTLEMENT_MUST_BE_FULL");
    const final = await confirmOperatorCashSettlement({ userId: operatorId, confirmedByUserId: adminId, amountCents: 10000, idempotencyKey: `ledger-settlement-final-${suffix}` });
    expect(final.outstandingCents).toBe(0);
    const released = await eventsPrisma.eventUser.findUniqueOrThrow({ where: { id: operatorId } });
    expect(released.status).toBe("ACTIVE"); expect(released.blockReason).toBeNull();
  });
  it("replays a settlement idempotently without creating another ledger entry", async () => {
    await eventsPrisma.eventOperatorLedgerEntry.create({ data: { userId: operatorId, entryType: "CASH_RECEIPT_DEBT", amountCents: 10000, idempotencyKey: `ledger-debt-replay-${suffix}` } });
    const key = `ledger-settlement-replay-${suffix}`;
    const first = await confirmOperatorCashSettlement({
      userId: operatorId,
      confirmedByUserId: adminId,
      amountCents: 10000,
      idempotencyKey: key,
    });
    const replay = await confirmOperatorCashSettlement({
      userId: operatorId,
      confirmedByUserId: adminId,
      amountCents: 10000,
      idempotencyKey: key,
    });
    expect(first.replayed).toBe(false);
    expect(replay.replayed).toBe(true);
    expect(await eventsPrisma.eventOperatorLedgerEntry.count({ where: { idempotencyKey: key } })).toBe(1);
  });

  it("does not release an administratively blocked operator after cash settlement", async () => {
    const blockedId = `ledger-admin-block-${suffix}`;
    await eventsPrisma.eventUser.create({
      data: {
        id: blockedId,
        username: blockedId,
        passwordHash: "integration-test",
        role: "OPERATOR",
        status: "BLOCKED",
        blockReason: "ADMINISTRATIVE",
      },
    });
    try {
      await eventsPrisma.eventOperatorLedgerEntry.create({
        data: {
          userId: blockedId,
          entryType: "CASH_RECEIPT_DEBT",
          amountCents: 5000,
          idempotencyKey: `ledger-admin-debt-${suffix}`,
        },
      });
      await confirmOperatorCashSettlement({
        userId: blockedId,
        confirmedByUserId: adminId,
        amountCents: 5000,
        idempotencyKey: `ledger-admin-settlement-${suffix}`,
      });
      const account = await eventsPrisma.eventUser.findUniqueOrThrow({ where: { id: blockedId } });
      expect(account.status).toBe("BLOCKED");
      expect(account.blockReason).toBe("ADMINISTRATIVE");
    } finally {
      await eventsPrisma.eventOperatorLedgerEntry.deleteMany({ where: { userId: blockedId } });
      await eventsPrisma.eventUser.deleteMany({ where: { id: blockedId } });
    }
  });

  it("rejects settlement that is not the exact outstanding balance", async () => {
    await eventsPrisma.eventOperatorLedgerEntry.create({ data: { userId: operatorId, entryType: "CASH_RECEIPT_DEBT", amountCents: 10000, idempotencyKey: `ledger-debt-over-${suffix}` } });
    await expect(confirmOperatorCashSettlement({
      userId: operatorId,
      confirmedByUserId: adminId,
      amountCents: 10001,
      idempotencyKey: `ledger-settlement-over-${suffix}`,
    })).rejects.toThrow("EVENT_OPERATOR_LEDGER_SETTLEMENT_MUST_BE_FULL");
  });
});
