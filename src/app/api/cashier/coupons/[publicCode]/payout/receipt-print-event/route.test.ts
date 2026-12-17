import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  receiptFindFirst: vi.fn(),
  printEventCreate: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: mocks.getSessionUser,
  authPrisma: {
    couponPayoutReceipt: { findFirst: mocks.receiptFindFirst },
    couponPayoutReceiptPrintEvent: { create: mocks.printEventCreate },
  },
  SESSION_COOKIE: "session",
}));

import { POST } from "./route";
import { NextRequest } from "next/server";

describe("cashier payout receipt print event route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSessionUser.mockResolvedValue({
      id: "cashier-1", role: "CASHIER", status: "ACTIVE", mustChangePassword: false, storeId: "store-1",
    });
    mocks.receiptFindFirst.mockResolvedValue({ id: "receipt-1", snapshot: { digitalOnly: false } });
    mocks.printEventCreate.mockResolvedValue({ id: "event-1" });
  });

  function request(body: unknown, origin = "https://app.example.test") {
    return new NextRequest("https://app.example.test/api/cashier/coupons/abcdefghijklmnopqrstuvwx/payout/receipt-print-event", {
      method: "POST",
      headers: { "content-type": "application/json", host: "app.example.test", origin },
      body: JSON.stringify(body),
    });
  }

  it("records a successful physical print for a paid redemption in the same store", async () => {
    const response = await POST(request({
      receiptCode: "MVP-12345678901234567890",
      outcome: "SENT",
    }), { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });

    expect(response.status).toBe(200);
    expect(mocks.receiptFindFirst).toHaveBeenCalledWith({
      where: {
        receiptCode: "MVP-12345678901234567890",
        storeId: "store-1",
        payout: {
          kind: "CUSTOMER_REDEMPTION",
          status: "PAID",
          coupon: { publicCode: "abcdefghijklmnopqrstuvwx", storeId: "store-1" },
        },
      },
      select: { id: true, snapshot: true },
    });
    expect(mocks.printEventCreate).toHaveBeenCalledWith({
      data: { receiptId: "receipt-1", outcome: "SENT", detail: null },
    });
  });

  it("records printer failures separately without changing payment status", async () => {
    const response = await POST(request({
      receiptCode: "MVP-12345678901234567890",
      outcome: "FAILED",
      detail: "Impressora sem papel",
    }), { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });

    expect(response.status).toBe(200);
    expect(mocks.printEventCreate).toHaveBeenCalledWith({
      data: { receiptId: "receipt-1", outcome: "FAILED", detail: "Impressora sem papel" },
    });
  });

  it("does not allow the cashier to print a digital-only abandoned-prize receipt", async () => {
    mocks.receiptFindFirst.mockResolvedValueOnce({ id: "receipt-1", snapshot: { digitalOnly: true } });
    const response = await POST(request({
      receiptCode: "MVP-12345678901234567890",
      outcome: "SENT",
    }), { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });

    expect(response.status).toBe(404);
    expect(mocks.printEventCreate).not.toHaveBeenCalled();
  });

  it("rejects a non-cashier actor", async () => {
    mocks.getSessionUser.mockResolvedValueOnce({
      id: "store-admin-1", role: "STORE_ADMIN", status: "ACTIVE", mustChangePassword: false, storeId: "store-1",
    });
    const response = await POST(request({
      receiptCode: "MVP-12345678901234567890",
      outcome: "SENT",
    }), { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });
    expect(response.status).toBe(403);
    expect(mocks.receiptFindFirst).not.toHaveBeenCalled();
  });

  it("rejects requests without same-origin protection", async () => {
    const response = await POST(request({
      receiptCode: "MVP-12345678901234567890",
      outcome: "SENT",
    }, "https://attacker.example"), { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });
    expect(response.status).toBe(403);
    expect(mocks.getSessionUser).not.toHaveBeenCalled();
  });
});
