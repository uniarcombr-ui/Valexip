import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  findCoupon: vi.fn(),
  findTransfers: vi.fn(),
  processWebhook: vi.fn(),
  attemptUpdateMany: vi.fn(),
  attemptFindFirst: vi.fn(),
  payoutUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: mocks.getSessionUser,
  SESSION_COOKIE: "session",
  authPrisma: {
    coupon: { findFirst: mocks.findCoupon },
    couponPayoutTransferAttempt: {
      updateMany: mocks.attemptUpdateMany,
      findFirst: mocks.attemptFindFirst,
    },
    couponPayout: { updateMany: mocks.payoutUpdateMany },
    auditEvent: { create: mocks.auditCreate },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/modules/payments/asaas", () => ({
  findAsaasTransfersByExternalReference: mocks.findTransfers,
}));
vi.mock("@/app/api/payments/asaas/transfers/webhook/route", () => ({
  POST: mocks.processWebhook,
}));

import { POST } from "./route";

const publicCode = "abcdefghijklmnopqrstuvwx";
const oldCheck = new Date(Date.now() - 6 * 60 * 1000);

function payoutAttempt(overrides: Record<string, unknown> = {}) {
  return {
    id: "attempt-1",
    status: "PROCESSING",
    providerStatus: null,
    providerFailureReason: null,
    providerTransferId: null,
    externalReference: "stable-payout-reference",
    requestedAt: new Date("2026-12-02T12:00:00.000Z"),
    lastReconciledAt: null,
    ...overrides,
  };
}

function request() {
  return new NextRequest("https://app.example.test/api/cashier/coupons/" + publicCode + "/payout/refresh", {
    method: "POST",
    headers: { host: "app.example.test", origin: "https://app.example.test", cookie: "session=valid" },
  });
}

describe("cashier payout API reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ASAAS_PIX_EXIT_WEBHOOK_TOKEN", "w".repeat(40));
    mocks.getSessionUser.mockResolvedValue({
      id: "cashier-1", role: "CASHIER", status: "ACTIVE", mustChangePassword: false, storeId: "store-1",
    });
    mocks.findCoupon.mockResolvedValue({
      payout: {
        id: "payout-1",
        status: "PROCESSING",
        providerStatus: null,
        providerFailureReason: null,
        externalReference: "stable-payout-reference",
        providerTransferId: null,
        transferAttempts: [payoutAttempt()],
      },
    });
    mocks.findTransfers.mockResolvedValue([]);
    mocks.attemptUpdateMany.mockResolvedValue({ count: 1 });
    mocks.attemptFindFirst.mockResolvedValue({ id: "attempt-1" });
    mocks.payoutUpdateMany.mockResolvedValue({ count: 1 });
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) => callback({
      couponPayoutTransferAttempt: {
        updateMany: mocks.attemptUpdateMany,
        findFirst: mocks.attemptFindFirst,
      },
      couponPayout: { updateMany: mocks.payoutUpdateMany },
      auditEvent: { create: mocks.auditCreate },
    }));
    mocks.processWebhook.mockResolvedValue({
      ok: true,
      json: async () => ({ received: true, outcome: "PROCESSING" }),
    });
  });

  it("releases an explicitly rejected Asaas transfer without waiting for webhook or API lookup", async () => {
    mocks.findCoupon.mockResolvedValueOnce({
      payout: {
        id: "payout-1", status: "FAILED", providerStatus: "REJECTED",
        providerFailureReason: "Saldo insuficiente para realizar a transferência.",
        externalReference: "stable-payout-reference", providerTransferId: null,
        transferAttempts: [payoutAttempt({
          status: "FAILED",
          providerStatus: "REJECTED",
          providerFailureReason: "Saldo insuficiente para realizar a transferência.",
        })],
      },
    });
    const response = await POST(request(), { params: Promise.resolve({ publicCode }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      refreshed: true,
      outcome: "FAILED",
      message: expect.stringContaining("Saldo insuficiente"),
    });
    expect(mocks.findTransfers).not.toHaveBeenCalled();
    expect(mocks.processWebhook).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("repairs a PROCESSING payout when the rejection was saved on the attempt but aggregate persistence failed", async () => {
    mocks.findCoupon.mockResolvedValueOnce({
      payout: {
        id: "payout-1", status: "PROCESSING", providerStatus: "RETRY_REQUESTED",
        providerFailureReason: null,
        externalReference: "stable-payout-reference", providerTransferId: null,
        transferAttempts: [payoutAttempt({
          status: "FAILED",
          providerStatus: "REJECTED",
          providerFailureReason: "Saldo insuficiente para realizar a transferência.",
        })],
      },
    });
    const response = await POST(request(), { params: Promise.resolve({ publicCode }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ outcome: "FAILED" });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.payoutUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: { in: ["PROCESSING", "UNKNOWN", "FAILED"] }, providerTransferId: null }),
      data: expect.objectContaining({ status: "FAILED", providerStatus: "REJECTED" }),
    }));
    expect(mocks.attemptUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: { in: ["PROCESSING", "UNKNOWN", "FAILED"] }, providerTransferId: null }),
      data: expect.objectContaining({ status: "FAILED", providerStatus: "REJECTED" }),
    }));
    expect(mocks.findTransfers).not.toHaveBeenCalled();
    expect(mocks.processWebhook).not.toHaveBeenCalled();
  });

  it("does not send another Pix when the first API lookup finds no transfer", async () => {
    const response = await POST(request(), { params: Promise.resolve({ publicCode }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ outcome: "AWAITING_SECOND_API_CHECK" });
    expect(mocks.findTransfers).toHaveBeenCalledTimes(1);
    expect(mocks.processWebhook).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("requires a second API lookup after the cooling-off interval before releasing the payout", async () => {
    mocks.findCoupon.mockResolvedValueOnce({
      payout: {
        id: "payout-1", status: "PROCESSING", providerStatus: "NOT_FOUND_FIRST_CHECK",
        providerFailureReason: null, externalReference: "stable-payout-reference",
        providerTransferId: null,
        transferAttempts: [payoutAttempt({ providerStatus: "NOT_FOUND_FIRST_CHECK", lastReconciledAt: oldCheck })],
      },
    });
    const response = await POST(request(), { params: Promise.resolve({ publicCode }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ outcome: "FAILED" });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.attemptUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ providerStatus: "NOT_FOUND_FIRST_CHECK" }),
      data: expect.objectContaining({ status: "FAILED", providerStatus: "NOT_CREATED_CONFIRMED" }),
    }));
    expect(mocks.processWebhook).not.toHaveBeenCalled();
  });

  it("does not release a payout if its aggregate state changed during reconciliation", async () => {
    mocks.findCoupon.mockResolvedValueOnce({
      payout: {
        id: "payout-1", status: "PROCESSING", providerStatus: "NOT_FOUND_FIRST_CHECK",
        providerFailureReason: null, externalReference: "stable-payout-reference",
        providerTransferId: null,
        transferAttempts: [payoutAttempt({ providerStatus: "NOT_FOUND_FIRST_CHECK", lastReconciledAt: oldCheck })],
      },
    });
    mocks.payoutUpdateMany.mockResolvedValueOnce({ count: 0 });
    const response = await POST(request(), { params: Promise.resolve({ publicCode }) });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining("Nenhuma nova tentativa foi liberada") });
    expect(mocks.attemptUpdateMany).not.toHaveBeenCalled();
  });

  it("recovers an existing transfer by exact external reference and sends it to canonical processing", async () => {
    mocks.findTransfers.mockResolvedValueOnce([{
      id: "asaas-transfer-1", externalReference: "stable-payout-reference",
    }]);
    const response = await POST(request(), { params: Promise.resolve({ publicCode }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ refreshed: true, outcome: "PROCESSING" });
    expect(mocks.findTransfers).toHaveBeenCalledWith(expect.objectContaining({
      externalReference: "stable-payout-reference",
    }));
    expect(mocks.attemptUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ providerTransferId: "asaas-transfer-1" }),
    }));
    expect(mocks.processWebhook).toHaveBeenCalledTimes(1);
    const internalRequest = mocks.processWebhook.mock.calls[0][0] as Request;
    expect(await internalRequest.json()).toMatchObject({
      event: "TRANSFER_PENDING",
      transfer: { id: "asaas-transfer-1", externalReference: "stable-payout-reference" },
    });
  });

  it("blocks multiple unlinked matches instead of guessing which transfer belongs to the attempt", async () => {
    mocks.findTransfers.mockResolvedValueOnce([
      { id: "asaas-transfer-a", externalReference: "stable-payout-reference" },
      { id: "asaas-transfer-b", externalReference: "stable-payout-reference" },
    ]);
    const response = await POST(request(), { params: Promise.resolve({ publicCode }) });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ requiresAdminReview: true });
    expect(mocks.auditCreate).toHaveBeenCalledTimes(1);
    expect(mocks.processWebhook).not.toHaveBeenCalled();
  });
});
