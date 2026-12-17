import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  findPayout: vi.fn(),
  getTransfer: vi.fn(),
  createTransfer: vi.fn(),
  userFind: vi.fn(),
  payoutFindInTx: vi.fn(),
  attemptCreate: vi.fn(),
  payoutUpdate: vi.fn(),
  attemptUpdateMany: vi.fn(),
  payoutUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: mocks.getSessionUser,
  SESSION_COOKIE: "session",
  authPrisma: { couponPayout: { findUnique: mocks.findPayout }, $transaction: mocks.transaction },
}));
vi.mock("@/modules/payments/asaas", () => ({
  getAsaasTransfer: mocks.getTransfer,
  createAsaasPixTransfer: mocks.createTransfer,
}));
vi.mock("@/lib/wallet/store-pix-key", () => ({
  decryptStorePixKey: () => "customer@example.test",
}));
vi.mock("@/lib/wallet/pix-key", () => ({
  normalizePixKeyForComparison: (key: string) => key.trim().toLowerCase(),
}));

import { POST } from "./route";

describe("ADMIN coupon payout retry route", () => {
  const previousAttempt = {
    id: "attempt-1", payoutId: "payout-1", attemptNumber: 1, status: "FAILED",
    providerTransferId: "transfer-old", externalReference: "stable-payout-reference",
    amountCents: 2500, pixKeyCiphertext: "ciphertext", pixKeyMasked: "cu***@example.test",
    pixKeyType: "EMAIL", providerStatus: "FAILED",
  };
  const payout = {
    id: "payout-1", status: "FAILED", amountCents: 2500,
    externalReference: "stable-payout-reference", transferAttempts: [previousAttempt],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSessionUser.mockResolvedValue({
      id: "admin-1", role: "ADMIN", status: "ACTIVE", mustChangePassword: false,
    });
    mocks.findPayout.mockResolvedValue(payout);
    mocks.getTransfer.mockResolvedValue({
      id: "transfer-old", status: "FAILED", externalReference: "stable-payout-reference",
      operationType: "PIX", value: 25,
      bankAccount: { pixAddressKey: "customer@example.test" },
    });
    mocks.createTransfer.mockResolvedValue({ id: "transfer-new", status: "PENDING" });
    mocks.userFind.mockResolvedValue({ id: "admin-1", role: "ADMIN", status: "ACTIVE" });
    mocks.payoutFindInTx.mockResolvedValue({ ...payout, transferAttempts: [previousAttempt] });
    mocks.attemptCreate.mockResolvedValue({
      id: "attempt-2", attemptNumber: 2, amountCents: 2500,
      externalReference: "stable-payout-reference", pixKeyCiphertext: "ciphertext",
      pixKeyType: "EMAIL", status: "PROCESSING",
    });
    mocks.payoutUpdate.mockResolvedValue({});
    mocks.attemptUpdateMany.mockResolvedValue({ count: 1 });
    mocks.payoutUpdateMany.mockResolvedValue({ count: 1 });
    mocks.auditCreate.mockResolvedValue({});
    const tx = {
      $queryRaw: vi.fn(),
      user: { findUnique: mocks.userFind },
      couponPayout: {
        findUnique: mocks.payoutFindInTx,
        update: mocks.payoutUpdate,
        updateMany: mocks.payoutUpdateMany,
      },
      couponPayoutTransferAttempt: { create: mocks.attemptCreate, updateMany: mocks.attemptUpdateMany },
      auditEvent: { create: mocks.auditCreate },
    };
    mocks.transaction.mockImplementation(async (callback: (value: typeof tx) => unknown) => callback(tx));
  });

  function request(body: unknown, origin = "https://app.example.test") {
    return new Request("https://app.example.test/api/admin/coupon-payouts/payout-1/retry", {
      method: "POST",
      headers: { "content-type": "application/json", host: "app.example.test", origin, cookie: "session=ok" },
      body: JSON.stringify(body),
    }) as never;
  }

  it("requires an active ADMIN", async () => {
    mocks.getSessionUser.mockResolvedValueOnce({
      id: "cashier-1", role: "CASHIER", status: "ACTIVE", mustChangePassword: false,
    });
    const response = await POST(request({ reason: "Falha confirmada pelo suporte" }), {
      params: Promise.resolve({ payoutId: "payout-1" }),
    });
    expect(response.status).toBe(403);
    expect(mocks.createTransfer).not.toHaveBeenCalled();
  });

  it("does not resend when Asaas has not confirmed a terminal failure", async () => {
    mocks.getTransfer.mockResolvedValueOnce({
      id: "transfer-old", status: "PENDING", externalReference: "stable-payout-reference",
      operationType: "PIX", value: 25,
      bankAccount: { pixAddressKey: "customer@example.test" },
    });
    const response = await POST(request({ reason: "Falha confirmada pelo suporte" }), {
      params: Promise.resolve({ payoutId: "payout-1" }),
    });
    expect(response.status).toBe(409);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createTransfer).not.toHaveBeenCalled();
  });

  it("creates a new attempt only after canonical terminal failure and explicit reason", async () => {
    const response = await POST(request({ reason: "Falha terminal confirmada pelo suporte" }), {
      params: Promise.resolve({ payoutId: "payout-1" }),
    });
    expect(response.status).toBe(202);
    expect(mocks.getTransfer).toHaveBeenCalledWith("transfer-old");
    expect(mocks.attemptCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        payoutId: "payout-1",
        attemptNumber: 2,
        externalReference: "stable-payout-reference",
        authorizedById: "admin-1",
        authorizationReason: "Falha terminal confirmada pelo suporte",
      }),
    }));
    expect(mocks.createTransfer).toHaveBeenCalledWith(expect.objectContaining({
      amountCents: 2500,
      externalReference: "stable-payout-reference",
    }));
    expect(mocks.attemptUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "attempt-2", providerTransferId: null, status: "PROCESSING" },
      data: expect.objectContaining({ providerTransferId: "transfer-new" }),
    }));
    expect(mocks.auditCreate).toHaveBeenCalled();
  });

  it("rejects a missing or too-short reason before querying the provider", async () => {
    const response = await POST(request({ reason: "falha" }), {
      params: Promise.resolve({ payoutId: "payout-1" }),
    });
    expect(response.status).toBe(400);
    expect(mocks.getTransfer).not.toHaveBeenCalled();
    expect(mocks.createTransfer).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests", async () => {
    const response = await POST(request({ reason: "Falha terminal confirmada" }, "https://attacker.test"), {
      params: Promise.resolve({ payoutId: "payout-1" }),
    });
    expect(response.status).toBe(403);
    expect(mocks.getSessionUser).not.toHaveBeenCalled();
  });

  it("keeps the authorized attempt processing after an ambiguous provider timeout and never blindly resends", async () => {
    mocks.createTransfer.mockRejectedValueOnce(new Error("network timeout after request was sent"));
    const response = await POST(request({ reason: "Falha terminal confirmada pelo suporte" }), {
      params: Promise.resolve({ payoutId: "payout-1" }),
    });
    expect(response.status).toBe(502);
    expect(mocks.attemptCreate).toHaveBeenCalledTimes(1);
    expect(mocks.createTransfer).toHaveBeenCalledTimes(1);
    expect(mocks.attemptUpdateMany).not.toHaveBeenCalled();
    // The durable reservation is created before the provider call; an unknown
    // HTTP outcome must remain PROCESSING and must not trigger a blind resend.
    expect(mocks.payoutUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "PROCESSING", providerTransferId: null }),
    }));
  });

});
