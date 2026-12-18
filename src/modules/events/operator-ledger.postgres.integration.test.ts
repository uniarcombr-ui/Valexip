import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eventsPrisma } from "@/lib/events/prisma";
import { confirmOperatorCashSettlement } from "./operator-ledger";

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
      data: { id: operatorId, username: operatorId, passwordHash: "integration-test", role: "OPERATOR", status: "BLOCKED" },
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

  it("keeps the operator blocked after a partial settlement and releases only at zero balance", async () => {
    await eventsPrisma.eventOperatorLedgerEntry.create({ data: { userId: operatorId, entryType: "CASH_RECEIPT_DEBT", amountCents: 10000, idempotencyKey: `ledger-debt-partial-${suffix}` } });
    const partial = await confirmOperatorCashSettlement({
      userId: operatorId,
      confirmedByUserId: adminId,
      amountCents: 4000,
      idempotencyKey: `ledger-settlement-partial-${suffix}`,
      reference: "cash receipt",
    });
    expect(partial.outstandingCents).toBe(6000);
    expect((await eventsPrisma.eventUser.findUniqueOrThrow({ where: { id: operatorId } })).status).toBe("BLOCKED");

    const final = await confirmOperatorCashSettlement({
      userId: operatorId,
      confirmedByUserId: adminId,
      amountCents: 6000,
      idempotencyKey: `ledger-settlement-final-${suffix}`,
    });
    expect(final.outstandingCents).toBe(0);
    expect((await eventsPrisma.eventUser.findUniqueOrThrow({ where: { id: operatorId } })).status).toBe("ACTIVE");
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

  it("rejects settlement above the outstanding balance", async () => {
    await eventsPrisma.eventOperatorLedgerEntry.create({ data: { userId: operatorId, entryType: "CASH_RECEIPT_DEBT", amountCents: 10000, idempotencyKey: `ledger-debt-over-${suffix}` } });
    await expect(confirmOperatorCashSettlement({
      userId: operatorId,
      confirmedByUserId: adminId,
      amountCents: 10001,
      idempotencyKey: `ledger-settlement-over-${suffix}`,
    })).rejects.toThrow("EVENT_OPERATOR_LEDGER_SETTLEMENT_EXCEEDS_BALANCE");
  });
});
