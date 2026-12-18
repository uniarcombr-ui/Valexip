import "server-only";
import { Prisma } from "@/generated/events-prisma/client";
import { eventsPrisma } from "@/lib/events/prisma";

type LedgerTransaction = Prisma.TransactionClient;

type CashReceiptDebtInput = {
  userId: string;
  eventId: string;
  occurrenceId: string;
  couponId: string;
  amountCents: number;
  idempotencyKey: string;
};

function validateAmount(amountCents: number) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error("EVENT_OPERATOR_LEDGER_AMOUNT_INVALID");
  }
}

export async function recordCashReceiptDebt(tx: LedgerTransaction, input: CashReceiptDebtInput) {
  validateAmount(input.amountCents);
  if (!input.userId || !input.eventId || !input.occurrenceId || !input.couponId
    || input.idempotencyKey.length < 16 || input.idempotencyKey.length > 200) {
    throw new Error("EVENT_OPERATOR_LEDGER_INPUT_INVALID");
  }

  await tx.$queryRaw`SELECT "id" FROM "EventUser" WHERE "id" = ${input.userId} FOR UPDATE`;
  const existing = await tx.eventOperatorLedgerEntry.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existing) {
    if (existing.userId !== input.userId || existing.eventId !== input.eventId
      || existing.occurrenceId !== input.occurrenceId || existing.couponId !== input.couponId
      || existing.entryType !== "CASH_RECEIPT_DEBT" || existing.amountCents !== input.amountCents) {
      throw new Error("EVENT_OPERATOR_LEDGER_IDEMPOTENCY_CONFLICT");
    }
    return existing;
  }

  const entry = await tx.eventOperatorLedgerEntry.create({
    data: {
      userId: input.userId,
      eventId: input.eventId,
      occurrenceId: input.occurrenceId,
      couponId: input.couponId,
      entryType: "CASH_RECEIPT_DEBT",
      amountCents: input.amountCents,
      idempotencyKey: input.idempotencyKey,
    },
  });
  await tx.eventAuditEvent.create({
    data: {
      actorId: input.userId,
      action: "EVENT_OPERATOR_CASH_DEBT_RECORDED",
      entityType: "EventOperatorLedgerEntry",
      entityId: entry.id,
      metadata: {
        eventId: input.eventId,
        occurrenceId: input.occurrenceId,
        couponId: input.couponId,
        amountCents: input.amountCents,
      },
    },
  });
  return entry;
}

export async function recordPartialCashReceipt(input: {
  userId: string; confirmedByUserId: string; amountCents: number; idempotencyKey: string;
  reference?: string | null; notes?: string | null;
}) {
  validateAmount(input.amountCents);
  if (!input.userId || !input.confirmedByUserId || input.idempotencyKey.length < 16 || input.idempotencyKey.length > 200) throw new Error("EVENT_OPERATOR_LEDGER_INPUT_INVALID");
  return eventsPrisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "EventUser" WHERE "id" = ${input.userId} FOR UPDATE`;
    const operator = await tx.eventUser.findUnique({ where: { id: input.userId }, select: { id: true, role: true } });
    if (!operator || operator.role !== "OPERATOR") throw new Error("EVENT_OPERATOR_LEDGER_USER_NOT_FOUND");
    const admin = await tx.eventUser.findUnique({ where: { id: input.confirmedByUserId }, select: { id: true, role: true, status: true, mustChangePassword: true } });
    if (!admin || admin.role !== "ADMIN" || admin.status !== "ACTIVE" || admin.mustChangePassword) throw new Error("EVENT_OPERATOR_LEDGER_ADMIN_FORBIDDEN");
    const replay = await tx.eventOperatorLedgerEntry.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (replay) {
      if (replay.userId !== input.userId || replay.entryType !== "PARTIAL_CASH_RECEIPT" || replay.amountCents !== input.amountCents || replay.confirmedByUserId !== admin.id) throw new Error("EVENT_OPERATOR_LEDGER_IDEMPOTENCY_CONFLICT");
      return { entry: replay, outstandingCents: await getOutstandingBalance(tx, input.userId), replayed: true };
    }
    const entry = await tx.eventOperatorLedgerEntry.create({ data: { userId: input.userId, entryType: "PARTIAL_CASH_RECEIPT", amountCents: input.amountCents, idempotencyKey: input.idempotencyKey, confirmedByUserId: admin.id, reference: input.reference?.trim() || null, notes: input.notes?.trim() || null } });
    const outstandingCents = await getOutstandingBalance(tx, input.userId);
    await tx.eventAuditEvent.create({ data: { actorId: admin.id, action: "EVENT_OPERATOR_PARTIAL_CASH_RECEIPT_RECORDED", entityType: "EventOperatorLedgerEntry", entityId: entry.id, metadata: { userId: input.userId, amountCents: input.amountCents, outstandingCents } } });
    return { entry, outstandingCents, replayed: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 15000, timeout: 30000 });
}
export async function confirmOperatorCashSettlement(input: {
  userId: string;
  confirmedByUserId: string;
  amountCents: number;
  idempotencyKey: string;
  reference?: string | null;
  notes?: string | null;
}) {
  validateAmount(input.amountCents);
  if (!input.userId || !input.confirmedByUserId
    || input.idempotencyKey.length < 16 || input.idempotencyKey.length > 200) {
    throw new Error("EVENT_OPERATOR_LEDGER_INPUT_INVALID");
  }

  return eventsPrisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "EventUser" WHERE "id" = ${input.userId} FOR UPDATE`;
    const operator = await tx.eventUser.findUnique({
      where: { id: input.userId },
      select: { id: true, status: true, role: true, blockReason: true },
    });
    if (!operator || operator.role !== "OPERATOR") throw new Error("EVENT_OPERATOR_LEDGER_USER_NOT_FOUND");
    const admin = await tx.eventUser.findUnique({
      where: { id: input.confirmedByUserId },
      select: { id: true, role: true, status: true, mustChangePassword: true },
    });
    if (!admin || admin.role !== "ADMIN" || admin.status !== "ACTIVE" || admin.mustChangePassword) {
      throw new Error("EVENT_OPERATOR_LEDGER_ADMIN_FORBIDDEN");
    }

    const replay = await tx.eventOperatorLedgerEntry.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (replay) {
      if (replay.userId !== input.userId || replay.entryType !== "CASH_SETTLEMENT"
        || replay.amountCents !== input.amountCents || replay.confirmedByUserId !== input.confirmedByUserId) {
        throw new Error("EVENT_OPERATOR_LEDGER_IDEMPOTENCY_CONFLICT");
      }
      return { entry: replay, outstandingCents: await getOutstandingBalance(tx, input.userId), replayed: true };
    }

    const outstandingCents = await getOutstandingBalance(tx, input.userId);
    if (input.amountCents !== outstandingCents) throw new Error("EVENT_OPERATOR_LEDGER_SETTLEMENT_MUST_BE_FULL");

    const entry = await tx.eventOperatorLedgerEntry.create({
      data: {
        userId: input.userId,
        entryType: "CASH_SETTLEMENT",
        amountCents: input.amountCents,
        idempotencyKey: input.idempotencyKey,
        confirmedByUserId: admin.id,
        reference: input.reference?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    });
    const remainingCents = outstandingCents - input.amountCents;
    if (remainingCents === 0 && operator.blockReason === "CASH_SETTLEMENT_PENDING") {
      await tx.eventUser.update({
        where: { id: input.userId },
        data: { status: "ACTIVE", blockReason: null },
      });
    }
    await tx.eventAuditEvent.create({
      data: {
        actorId: admin.id,
        action: "EVENT_OPERATOR_CASH_SETTLEMENT_CONFIRMED",
        entityType: "EventOperatorLedgerEntry",
        entityId: entry.id,
        metadata: {
          userId: input.userId,
          amountCents: input.amountCents,
          outstandingBeforeCents: outstandingCents,
          outstandingAfterCents: remainingCents,
          reference: entry.reference,
        },
      },
    });
    return { entry, outstandingCents: remainingCents, replayed: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 15000, timeout: 30000 });
}

export async function getOutstandingBalance(tx: LedgerTransaction, userId: string) {
  const entries = await tx.eventOperatorLedgerEntry.groupBy({
    by: ["entryType"],
    where: { userId },
    _sum: { amountCents: true },
  });
  const totals = new Map(entries.map((entry) => [entry.entryType, entry._sum.amountCents ?? 0]));
  return Math.max(0,
    (totals.get("CASH_RECEIPT_DEBT") ?? 0) - (totals.get("CASH_SETTLEMENT") ?? 0),
  );
}


export async function blockOperatorsWithCashDebtsForClosedGroup(
  tx: LedgerTransaction,
  input: { groupId: string; occurrenceId: string; actorId: string | null },
) {
  const debts = await tx.eventOperatorLedgerEntry.findMany({
    where: {
      entryType: "CASH_RECEIPT_DEBT",
      occurrenceId: input.occurrenceId,
      coupon: { groupId: input.groupId },
    },
    select: { userId: true },
    distinct: ["userId"],
  });

  for (const { userId } of debts) {
    await tx.$queryRaw`SELECT "id" FROM "EventUser" WHERE "id" = ${userId} FOR UPDATE`;
    const outstandingCents = await getOutstandingBalance(tx, userId);
    if (outstandingCents <= 0) continue;

    const operator = await tx.eventUser.findUnique({
      where: { id: userId },
      select: { status: true, role: true, blockReason: true },
    });
    if (!operator || operator.role !== "OPERATOR" || operator.status === "BLOCKED") continue;

    await tx.eventUser.update({ where: { id: userId }, data: { status: "BLOCKED", blockReason: "CASH_SETTLEMENT_PENDING" } });
    await tx.eventAuditEvent.create({
      data: {
        actorId: input.actorId,
        action: "EVENT_OPERATOR_CASH_BLOCKED_AFTER_GROUP_CLOSE",
        entityType: "EventUser",
        entityId: userId,
        metadata: {
          occurrenceId: input.occurrenceId,
          groupId: input.groupId,
          outstandingCents,
          reason: "CASH_SETTLEMENT_PENDING",
        },
      },
    });
  }
}
