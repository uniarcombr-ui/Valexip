import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  billingFind: vi.fn(),
  eventFind: vi.fn(),
  eventUpsert: vi.fn(),
  eventUpdate: vi.fn(),
  billingUpdate: vi.fn(),
  transaction: vi.fn(),
  releaseCounter: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ authPrisma: { $transaction: mocks.transaction } }));
vi.mock("@/modules/benefits/release-paid-store-billing-counter", () => ({
  releasePaidStoreBillingCounter: mocks.releaseCounter,
}));

import { reconcileStoreBillingPayment } from "./reconcile-store-billing-payment";

describe("provider-neutral store billing reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.billingFind.mockResolvedValue({
      id: "billing-1", amountCents: 12550, status: "PENDING",
      provider: "ASAAS", providerPaymentId: null, providerQrCodeId: "qr-1",
    });
    mocks.eventFind.mockResolvedValue(null);
    mocks.eventUpsert.mockResolvedValue({});
    mocks.eventUpdate.mockResolvedValue({});
    mocks.billingUpdate.mockResolvedValue({ count: 1 });
    const tx = {
      storeBilling: { findUnique: mocks.billingFind, updateMany: mocks.billingUpdate },
      providerWebhookEvent: {
        findUnique: mocks.eventFind, upsert: mocks.eventUpsert, update: mocks.eventUpdate,
      },
    };
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) => callback(tx));
  });

  const input = {
    provider: "ASAAS",
    providerEventId: "evt-1",
    eventType: "PAYMENT_RECEIVED",
    rawPayload: '{"id":"evt-1"}',
    payment: {
      id: "pay-1", status: "RECEIVED", billingType: "PIX" as const,
      value: 125.5, externalReference: "store-billing-cycle-1", qrCodeId: "qr-1",
    },
  };

  it("records provider event, confirms the exact billing and releases its counter atomically", async () => {
    await expect(reconcileStoreBillingPayment(input)).resolves.toBe("BILLING_PAID");
    expect(mocks.eventUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { provider_providerEventId: { provider: "ASAAS", providerEventId: "evt-1" } },
    }));
    expect(mocks.billingUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "billing-1", status: { not: "PAID" } },
      data: expect.objectContaining({ status: "PAID", provider: "ASAAS", providerPaymentId: "pay-1" }),
    }));
    expect(mocks.releaseCounter).toHaveBeenCalledWith(expect.anything(), "billing-1");
    expect(mocks.eventUpdate).toHaveBeenCalled();
  });

  it("does not repeat settlement for an already processed provider event", async () => {
    mocks.eventFind.mockResolvedValueOnce({ processedAt: new Date() });
    await expect(reconcileStoreBillingPayment(input)).resolves.toBe("DUPLICATE");
    expect(mocks.billingUpdate).not.toHaveBeenCalled();
    expect(mocks.releaseCounter).not.toHaveBeenCalled();
  });

  it("rejects a payment from a different provider", async () => {
    mocks.billingFind.mockResolvedValueOnce({
      id: "billing-1", amountCents: 12550, status: "PENDING",
      provider: "EFI", providerPaymentId: null,
    });
    await expect(reconcileStoreBillingPayment(input)).rejects.toThrow("STORE_BILLING_PROVIDER_MISMATCH");
    expect(mocks.billingUpdate).not.toHaveBeenCalled();
  });

  it("rejects a payment linked to a different Pix QR code", async () => {
    await expect(reconcileStoreBillingPayment({
      ...input, payment: { ...input.payment, qrCodeId: "qr-other" },
    })).rejects.toThrow("STORE_BILLING_QR_CODE_MISMATCH");
    expect(mocks.billingUpdate).not.toHaveBeenCalled();
  });

  it("rejects amount mismatch without settling the billing", async () => {
    await expect(reconcileStoreBillingPayment({
      ...input, payment: { ...input.payment, value: 125.49 },
    })).rejects.toThrow("STORE_BILLING_AMOUNT_MISMATCH");
    expect(mocks.billingUpdate).not.toHaveBeenCalled();
  });
});
