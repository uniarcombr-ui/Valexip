import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  queryRaw: vi.fn(),
  ledgerFindUnique: vi.fn(),
  ledgerCreate: vi.fn(),
  couponFindUnique: vi.fn(),
  couponUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: mocks.getSessionUser,
  authPrisma: { $transaction: mocks.transaction },
  SESSION_COOKIE: "session",
}));

import { POST } from "./route";

const code = "abcdefghijklmnopqrstuvwx";
const user = { id: "cashier-1", role: "CASHIER", status: "ACTIVE", mustChangePassword: false, storeId: "store-1" };
const entry = {
  id: "ledger-1", amountCents: 25000, receiptCode: "APE-0123456789ABCDEF0123",
  idempotencyKey: "delivery-idempotency-key-123", createdAt: new Date("2026-12-26T12:00:00.000Z"),
  storeId: "store-1", actorId: "cashier-1",
};

function request(body: unknown) {
  return new NextRequest(`https://app.example.test/api/cashier/coupons/${code}/delivery`, {
    method: "POST",
    headers: { origin: "https://app.example.test", host: "app.example.test", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("cashier goods delivery route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSessionUser.mockResolvedValue(user);
    mocks.queryRaw.mockResolvedValue([{ id: "coupon-1" }]);
    mocks.ledgerFindUnique.mockResolvedValue(null);
    mocks.couponFindUnique.mockResolvedValue({
      id: "coupon-1", publicCode: code, storeId: "store-1", prizeModality: "GOODS",
      status: "WINNER", customerRedemptionDeadline: new Date(Date.now() + 86400000),
      batch: { sequenceNumber: 8, status: "DRAWN", prizePerWinnerCents: 25000 },
      store: { name: "Mercado Teste" },
    });
    mocks.ledgerCreate.mockResolvedValue(entry);
    mocks.couponUpdateMany.mockResolvedValue({ count: 1 });
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) => callback({
      $queryRaw: mocks.queryRaw,
      storeWalletLedgerEntry: { findUnique: mocks.ledgerFindUnique, create: mocks.ledgerCreate },
      coupon: { findUnique: mocks.couponFindUnique, updateMany: mocks.couponUpdateMany },
      auditEvent: { create: mocks.auditCreate },
    }));
  });

  it("confirms goods delivery and creates exactly one wallet credit", async () => {
    const response = await POST(request({ idempotencyKey: "delivery-idempotency-key-123" }), {
      params: Promise.resolve({ publicCode: code }),
    });
    expect(response.status).toBe(201);
    expect(mocks.ledgerCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        storeId: "store-1", couponId: "coupon-1", actorId: "cashier-1",
        entryType: "GOODS_DELIVERY_CREDIT", amountCents: 25000,
      }),
    }));
    expect(mocks.couponUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "coupon-1", status: "WINNER", prizeModality: "GOODS" },
      data: expect.objectContaining({ status: "REDEEMED" }),
    }));
    expect(await response.json()).toMatchObject({
      delivery: { confirmed: true, receiptCode: entry.receiptCode, amountCents: 25000, creditedToStoreWallet: true },
      replayed: false,
    });
  });

  it("replays the same idempotent delivery without creating another credit", async () => {
    mocks.ledgerFindUnique.mockResolvedValue(entry);
    const response = await POST(request({ idempotencyKey: entry.idempotencyKey }), {
      params: Promise.resolve({ publicCode: code }),
    });
    expect(response.status).toBe(200);
    expect(mocks.ledgerCreate).not.toHaveBeenCalled();
    expect(mocks.couponUpdateMany).not.toHaveBeenCalled();
  });

  it("rejects a Pix prize", async () => {
    mocks.couponFindUnique.mockResolvedValueOnce({
      id: "coupon-1", publicCode: code, storeId: "store-1", prizeModality: "PIX",
      status: "WINNER", customerRedemptionDeadline: new Date(Date.now() + 86400000),
      batch: { sequenceNumber: 8, status: "DRAWN", prizePerWinnerCents: 25000 }, store: { name: "Mercado Teste" },
    });
    const response = await POST(request({ idempotencyKey: "delivery-idempotency-key-123" }), {
      params: Promise.resolve({ publicCode: code }),
    });
    expect(response.status).toBe(409);
    expect(mocks.ledgerCreate).not.toHaveBeenCalled();
  });

  it("rejects delivery after the seven-day redemption deadline", async () => {
    mocks.couponFindUnique.mockResolvedValueOnce({
      id: "coupon-1", publicCode: code, storeId: "store-1", prizeModality: "GOODS",
      status: "WINNER", customerRedemptionDeadline: new Date(Date.now() - 1000),
      batch: { sequenceNumber: 8, status: "DRAWN", prizePerWinnerCents: 25000 }, store: { name: "Mercado Teste" },
    });
    const response = await POST(request({ idempotencyKey: "delivery-idempotency-key-123" }), {
      params: Promise.resolve({ publicCode: code }),
    });
    expect(response.status).toBe(410);
    expect(mocks.ledgerCreate).not.toHaveBeenCalled();
  });
});
