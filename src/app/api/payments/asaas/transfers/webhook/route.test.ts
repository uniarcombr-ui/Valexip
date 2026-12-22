import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getTransfer: vi.fn(),
  findPayout: vi.fn(),
  findAttempt: vi.fn(),
  attemptFindInTx: vi.fn(),
  attemptFindFirst: vi.fn(),
  attemptUpdate: vi.fn(),
  eventFind: vi.fn(),
  eventUpsert: vi.fn(),
  eventUpdate: vi.fn(),
  couponUpdateMany: vi.fn(),
  couponFind: vi.fn(),
  payoutUpdate: vi.fn(),
  payoutFindInTx: vi.fn(),
  auditCreate: vi.fn(),
  receiptUpsert: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({
  authPrisma: { couponPayout: { findUnique: mocks.findPayout }, couponPayoutTransferAttempt: { findUnique: mocks.findAttempt }, $transaction: mocks.transaction },
}));
vi.mock("@/modules/payments/asaas", () => ({ getAsaasTransfer: mocks.getTransfer }));
vi.mock("@/lib/wallet/store-pix-key", () => ({ decryptStorePixKey: () => "customer@example.test" }));

import { POST } from "./route";

describe("Asaas coupon transfer webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ASAAS_PIX_EXIT_WEBHOOK_TOKEN", "t".repeat(40));
    mocks.getTransfer.mockResolvedValue({
      id: "transfer-1", status: "PENDING", externalReference: "coupon-payout-1",
      operationType: "PIX", value: 25, bankAccount: { pixAddressKey: "customer@example.test" },
    });
    mocks.findAttempt.mockResolvedValue({
      id: "attempt-1", payoutId: "payout-1", attemptNumber: 1, externalReference: "coupon-payout-1",
      status: "PROCESSING", amountCents: 2500, providerTransferId: "transfer-1",
      pixKeyCiphertext: "ciphertext", pixKeyType: "EMAIL", pixKeyMasked: "cu***@example.test",
      payout: {
        id: "payout-1", couponId: "coupon-1", storeId: "store-1", requestedById: "cashier-1",
        kind: "CUSTOMER_REDEMPTION", status: "PROCESSING", amountCents: 2500, method: "PIX",
        store: { name: "Loja Teste" },
        coupon: { status: "WINNER", publicCode: "CUPOM-TESTE", batch: { sequenceNumber: 3 } },
      },
    });
    mocks.eventFind.mockResolvedValue(null);
    mocks.eventUpsert.mockResolvedValue({});
    mocks.eventUpdate.mockResolvedValue({});
    mocks.couponUpdateMany.mockResolvedValue({ count: 1 });
    mocks.couponFind.mockResolvedValue({ status: "REDEEMED" });
    mocks.payoutUpdate.mockResolvedValue({});
    mocks.payoutFindInTx.mockResolvedValue({ status: "PROCESSING" });
    mocks.attemptFindInTx.mockResolvedValue({ status: "PROCESSING", attemptNumber: 1, payoutId: "payout-1" });
    mocks.attemptFindFirst.mockResolvedValue({ id: "attempt-1", attemptNumber: 1 });
    mocks.attemptUpdate.mockResolvedValue({});
    mocks.auditCreate.mockResolvedValue({});
    const tx = {
      providerWebhookEvent: { findUnique: mocks.eventFind, upsert: mocks.eventUpsert, update: mocks.eventUpdate },
      coupon: { updateMany: mocks.couponUpdateMany, findUnique: mocks.couponFind },
      couponPayout: { update: mocks.payoutUpdate, findUnique: mocks.payoutFindInTx },
      couponPayoutTransferAttempt: { findUnique: mocks.attemptFindInTx, findFirst: mocks.attemptFindFirst, update: mocks.attemptUpdate },
      couponPayoutReceipt: { upsert: mocks.receiptUpsert },
      auditEvent: { create: mocks.auditCreate },
    };
    mocks.transaction.mockImplementation(async (callback: (value: typeof tx) => unknown) => callback(tx));
  });

  function request(payload: unknown, token = "t".repeat(40)) {
    return new Request("https://example.test/api/payments/asaas/transfers/webhook", {
      method: "POST", headers: { "content-type": "application/json", "asaas-access-token": token },
      body: JSON.stringify(payload),
    }) as never;
  }
  const notification = (event = "TRANSFER_PENDING") => ({
    id: "evt-1", event, transfer: { id: "transfer-1", externalReference: "coupon-payout-1" },
  });

  it("keeps a payout processing while the provider transfer is pending", async () => {
    const response = await POST(request(notification()));
    expect(response.status).toBe(200);
    expect(mocks.payoutUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "payout-1" },
      data: expect.objectContaining({ status: "PROCESSING", providerStatus: "PENDING" }),
    }));
    expect(mocks.couponUpdateMany).not.toHaveBeenCalled();
  });

  it("normalizes internal polling event IDs to the canonical transfer state", async () => {
    const response = await POST(request({
      id: "platform_poll_random-uuid",
      event: "TRANSFER_PENDING",
      transfer: { id: "transfer-1", externalReference: "coupon-payout-1" },
    }));
    expect(response.status).toBe(200);
    expect(mocks.eventUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { provider_providerEventId: { provider: "ASAAS", providerEventId: "platform_poll_transfer-1_PENDING" } },
    }));
  });

  it("marks the coupon and payout paid only after canonical DONE and matching Pix destination", async () => {
    mocks.getTransfer.mockResolvedValueOnce({
      id: "transfer-1", status: "DONE", externalReference: "coupon-payout-1",
      operationType: "PIX", value: 25, bankAccount: { pixAddressKey: "customer@example.test" },
      transactionReceiptUrl: "https://receipt.example.test/1",
    });
    const response = await POST(request(notification("TRANSFER_DONE")));
    expect(response.status).toBe(200);
    expect(mocks.couponUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "coupon-1", storeId: "store-1", status: "WINNER" },
      data: expect.objectContaining({ status: "REDEEMED" }),
    }));
    expect(mocks.payoutUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "PAID", providerStatus: "DONE", providerTransferId: "transfer-1" }),
    }));
    expect(mocks.receiptUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { payoutId: "payout-1" },
      create: expect.objectContaining({
        storeId: "store-1",
        snapshot: expect.objectContaining({
          status: "PAID",
          storeName: "Loja Teste",
          couponCode: "CUPOM-TESTE",
          amountCents: 2500,
          description: "Valor integral do prêmio transferido ao consumidor por Pix.",
        }),
      }),
      update: {},
    }));
  });

  it("creates a digital-only receipt for a store abandoned-prize claim", async () => {
    mocks.findAttempt.mockResolvedValueOnce({
      id: "attempt-1", payoutId: "payout-1", attemptNumber: 1, externalReference: "coupon-payout-1",
      status: "PROCESSING", amountCents: 2500, providerTransferId: "transfer-1",
      pixKeyCiphertext: "ciphertext", pixKeyType: "EMAIL", pixKeyMasked: "lo***@example.test",
      payout: { id: "payout-1", couponId: "coupon-1", storeId: "store-1", requestedById: "store-admin-1",
        kind: "STORE_EXPIRED_CLAIM", status: "PROCESSING", amountCents: 2500, method: "PIX",
        store: { name: "Loja Teste" },
        coupon: { status: "STORE_CLAIMABLE", publicCode: "CUPOM-TESTE", batch: { sequenceNumber: 3 } } },
    });
    mocks.getTransfer.mockResolvedValueOnce({
      id: "transfer-1", status: "DONE", externalReference: "coupon-payout-1",
      operationType: "PIX", value: 25, bankAccount: { pixAddressKey: "customer@example.test" },
    });
    const response = await POST(request(notification("TRANSFER_DONE")));
    expect(response.status).toBe(200);
    expect(mocks.couponUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "coupon-1", storeId: "store-1", status: "STORE_CLAIMABLE" },
      data: expect.objectContaining({ status: "STORE_REDEEMED" }),
    }));
    expect(mocks.receiptUpsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        snapshot: expect.objectContaining({
          operationKind: "STORE_EXPIRED_CLAIM",
          digitalOnly: true,
          description: "Saque do prêmio não resgatado pelo consumidor no prazo de 30 dias, realizado pela loja.",
        }),
      }),
    }));
  });

  it("does not mark paid when the provider destination differs", async () => {
    mocks.getTransfer.mockResolvedValueOnce({
      id: "transfer-1", status: "DONE", externalReference: "coupon-payout-1",
      operationType: "PIX", value: 25, bankAccount: { pixAddressKey: "wrong@example.test" },
    });
    const response = await POST(request(notification("TRANSFER_DONE")));
    expect(response.status).toBe(409);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects a transfer amount mismatch", async () => {
    mocks.getTransfer.mockResolvedValueOnce({
      id: "transfer-1", status: "DONE", externalReference: "coupon-payout-1",
      operationType: "PIX", value: 24.99, bankAccount: { pixAddressKey: "customer@example.test" },
    });
    const response = await POST(request(notification("TRANSFER_DONE")));
    expect(response.status).toBe(409);
    expect(mocks.payoutUpdate).not.toHaveBeenCalled();
  });

  it("acknowledges an already processed event without applying it again", async () => {
    mocks.eventFind.mockResolvedValueOnce({ processedAt: new Date() });
    const response = await POST(request(notification()));
    expect(response.status).toBe(200);
    expect(mocks.payoutUpdate).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it("does not replay side effects when another event already paid the payout", async () => {
    // The outer lookup is intentionally stale; the transaction sees the committed state.
    mocks.payoutFindInTx.mockResolvedValueOnce({ status: "PAID" });
    const response = await POST(request(notification("TRANSFER_DONE")));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, outcome: "ALREADY_PAID" });
    expect(mocks.couponUpdateMany).not.toHaveBeenCalled();
    expect(mocks.payoutUpdate).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it("does not let a delayed failure from an older attempt downgrade a newer attempt", async () => {
    mocks.getTransfer.mockResolvedValueOnce({
      id: "transfer-1", status: "FAILED", externalReference: "coupon-payout-1",
      operationType: "PIX", value: 25, bankAccount: { pixAddressKey: "customer@example.test" },
      failReason: "Rejected",
    });
    mocks.attemptFindFirst.mockResolvedValueOnce({ id: "attempt-2", attemptNumber: 2 });
    const response = await POST(request(notification("TRANSFER_FAILED")));
    expect(response.status).toBe(200);
    expect(mocks.attemptUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "attempt-1" },
      data: expect.objectContaining({ status: "FAILED" }),
    }));
    expect(mocks.payoutUpdate).not.toHaveBeenCalled();
  });

  it("does not correlate an unlinked webhook by the shared external reference", async () => {
    mocks.findAttempt.mockResolvedValueOnce(null);
    const response = await POST(request(notification()));
    expect(response.status).toBe(503);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("acknowledges payment events without requiring transfer fields", async () => {
    const response = await POST(request({
      id: "evt_d26e303b238e509335ac9ba210e51b0f&1658101183",
      event: "PAYMENT_RECEIVED",
      dateCreated: "2026-12-01 20:58:28",
      payment: { object: "payment", id: "pay_0_4q6k4vyhpzbdq6", value: 14.25, billingType: "PIX", status: "RECEIVED" },
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, ignored: true });
    expect(mocks.getTransfer).not.toHaveBeenCalled();
    expect(mocks.findAttempt).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid webhook token", async () => {
    const response = await POST(request(notification(), "invalid"));
    expect(response.status).toBe(401);
    expect(mocks.getTransfer).not.toHaveBeenCalled();
  });
});
