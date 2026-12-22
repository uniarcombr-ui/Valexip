import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPayment: vi.fn(),
  reconcile: vi.fn(),
}));
vi.mock("@/modules/payments/asaas", () => ({ getAsaasPayment: mocks.getPayment }));
vi.mock("@/modules/benefits/reconcile-store-billing-payment", () => ({
  reconcileStoreBillingPayment: mocks.reconcile,
}));

import { POST } from "./route";

describe("Asaas webhook ingress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ASAAS_PIX_ENTRY_WEBHOOK_TOKEN", "t".repeat(40));
    mocks.getPayment.mockResolvedValue({
      id: "pay-1", status: "RECEIVED", billingType: "PIX",
      value: 125.5, externalReference: "store-billing-cycle-1", pixQrCodeId: "qr-1",
    });
    mocks.reconcile.mockResolvedValue("BILLING_PAID");
  });

  function request(payload: unknown, token = "t".repeat(40)) {
    return new Request("https://example.test/api/payments/asaas/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "asaas-access-token": token },
      body: JSON.stringify(payload),
    }) as never;
  }

  it("validates canonical Asaas payment and delegates reconciliation", async () => {
    const payload = { id: "evt-1", event: "PAYMENT_RECEIVED", payment: { id: "pay-1" } };
    const response = await POST(request(payload));
    expect(response.status).toBe(200);
    expect(mocks.reconcile).toHaveBeenCalledWith(expect.objectContaining({
      provider: "ASAAS",
      providerEventId: "evt-1",
      eventType: "PAYMENT_RECEIVED",
      payment: expect.objectContaining({
        id: "pay-1", status: "RECEIVED", billingType: "PIX",
        value: 125.5, externalReference: "store-billing-cycle-1", qrCodeId: "qr-1",
      }),
    }));
  });

  it("rejects an incorrect webhook token before querying the provider", async () => {
    const response = await POST(request({
      id: "evt-1", event: "PAYMENT_RECEIVED", payment: { id: "pay-1" },
    }, "wrong"));
    expect(response.status).toBe(401);
    expect(mocks.getPayment).not.toHaveBeenCalled();
  });

  it("ignores unrelated provider events", async () => {
    const response = await POST(request({
      id: "evt-2", event: "PAYMENT_CREATED", payment: { id: "pay-1" },
    }));
    expect(response.status).toBe(200);
    expect(mocks.getPayment).not.toHaveBeenCalled();
    expect(mocks.reconcile).not.toHaveBeenCalled();
  });

  it("does not reconcile until the provider reports a canonical paid status", async () => {
    mocks.getPayment.mockResolvedValueOnce({
      id: "pay-1", status: "PENDING", billingType: "PIX",
      value: 125.5, externalReference: "store-billing-cycle-1",
    });
    const response = await POST(request({
      id: "evt-3", event: "PAYMENT_RECEIVED", payment: { id: "pay-1" },
    }));
    expect(response.status).toBe(503);
    expect(mocks.reconcile).not.toHaveBeenCalled();
  });
});
