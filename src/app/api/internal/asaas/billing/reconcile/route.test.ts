import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  listByQrCode: vi.fn(),
  listByReference: vi.fn(),
  reconcile: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  authPrisma: { storeBilling: { findMany: mocks.findMany } },
}));
vi.mock("@/modules/payments/asaas", () => ({
  listAsaasPaymentsByExternalReference: mocks.listByReference,
  listAsaasPaymentsByQrCode: mocks.listByQrCode,
}));
vi.mock("@/modules/benefits/reconcile-store-billing-payment", () => ({
  reconcileStoreBillingPayment: mocks.reconcile,
}));

import { POST } from "./route";

const token = "r".repeat(40);
function request(value = token) {
  return new Request("https://example.test/api/internal/asaas/billing/reconcile", {
    method: "POST",
    headers: { authorization: "Bearer " + value },
  }) as never;
}

describe("Asaas store billing reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ASAAS_RECONCILIATION_TOKEN", token);
    mocks.findMany.mockResolvedValue([{
      id: "billing-1", amountCents: 2500, externalReference: "billing-ref",
      provider: "ASAAS", providerQrCodeId: "qr-1",
    }]);
    mocks.listByQrCode.mockResolvedValue([{
      id: "payment-1", pixQrCodeId: "qr-1", externalReference: "billing-ref",
      billingType: "PIX", status: "RECEIVED", value: 25,
    }]);
    mocks.listByReference.mockResolvedValue([]);
    mocks.reconcile.mockResolvedValue("BILLING_PAID");
  });

  it("rejects unauthorized requests before reading billings", async () => {
    const response = await POST(request("invalid"));
    expect(response.status).toBe(401);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("queries only Asaas billings and delegates canonical paid state to shared reconciliation", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, checked: 1, confirmed: 1, errors: 0 });
    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { provider: "ASAAS", status: { in: ["PENDING", "PROCESSING"] } },
    }));
    expect(mocks.reconcile).toHaveBeenCalledWith({
      provider: "ASAAS",
      providerEventId: "reconciliation_payment-1",
      eventType: "RECONCILIATION",
      rawPayload: JSON.stringify({
        id: "payment-1", pixQrCodeId: "qr-1", externalReference: "billing-ref",
        billingType: "PIX", status: "RECEIVED", value: 25,
      }),
      payment: {
        id: "payment-1", status: "RECEIVED", billingType: "PIX",
        value: 25, externalReference: "billing-ref", qrCodeId: "qr-1",
      },
    });
  });

  it("uses external reference when a billing has no QR code ID", async () => {
    mocks.findMany.mockResolvedValueOnce([{
      id: "billing-2", amountCents: 2500, externalReference: "billing-ref",
      provider: "ASAAS", providerQrCodeId: null,
    }]);
    mocks.listByReference.mockResolvedValueOnce([{
      id: "payment-2", externalReference: "billing-ref",
      billingType: "PIX", status: "CONFIRMED", value: 25,
    }]);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.listByReference).toHaveBeenCalledWith("billing-ref");
    expect(mocks.reconcile).toHaveBeenCalledWith(expect.objectContaining({
      providerEventId: "reconciliation_payment-2",
      payment: expect.objectContaining({ id: "payment-2", status: "CONFIRMED" }),
    }));
  });

  it("does not reconcile ambiguous or mismatched provider results", async () => {
    mocks.listByQrCode.mockResolvedValueOnce([
      { id: "payment-a", pixQrCodeId: "qr-1", externalReference: "billing-ref", billingType: "PIX", status: "RECEIVED", value: 25 },
      { id: "payment-b", pixQrCodeId: "qr-1", externalReference: "billing-ref", billingType: "PIX", status: "RECEIVED", value: 25 },
    ]);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: false, errors: 1 });
    expect(mocks.reconcile).not.toHaveBeenCalled();
  });
});
