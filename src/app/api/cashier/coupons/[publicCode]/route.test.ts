import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  couponFindFirst: vi.fn(),
  storePixFindUnique: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: mocks.getSessionUser,
  authPrisma: {
    coupon: { findFirst: mocks.couponFindFirst },
    storePixKey: { findUnique: mocks.storePixFindUnique },
  },
  SESSION_COOKIE: "session",
}));

import { GET } from "./route";
import { NextRequest } from "next/server";

describe("cashier coupon lookup route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSessionUser.mockResolvedValue({
      id: "cashier-1", role: "CASHIER", status: "ACTIVE", mustChangePassword: false, storeId: "store-1",
    });
    mocks.couponFindFirst.mockResolvedValue({
      id: "coupon-1",
      publicCode: "abcdefghijklmnopqrstuvwx",
      purchaseAmountCents: 5000,
      status: "REDEEMED",
      issuedAt: new Date("2026-11-28T12:00:00.000Z"),
      drawnAt: new Date("2026-11-28T13:00:00.000Z"),
      customerRedemptionDeadline: new Date("2026-12-28T13:00:00.000Z"),
      redeemedAt: new Date("2026-11-28T14:00:00.000Z"),
      batch: { sequenceNumber: 7, status: "DRAWN", completedAt: new Date("2026-11-28T13:00:00.000Z"), storeId: null, prizePerWinnerCents: 5000 },
      payout: {
        kind: "CUSTOMER_REDEMPTION",
        method: "GOODS",
        status: "PAID",
        amountCents: 5000,
        pixKeyMasked: "••••••1234",
        providerStatus: "DONE",
        providerTransferId: "transfer-1",
        providerReceiptUrl: null,
        requestedAt: new Date("2026-11-28T13:01:00.000Z"),
        paidAt: new Date("2026-11-28T13:02:00.000Z"),
        receipt: {
          receiptCode: "MVP-12345678901234567890",
          version: 1,
          snapshot: {
            status: "PAID",
            storeName: "Loja Teste",
            couponCode: "abcdefghijklmnopqrstuvwx",
            amountCents: 5000,
            operationKind: "CUSTOMER_REDEMPTION",
            method: "GOODS",
            digitalOnly: false,
          },
          createdAt: new Date("2026-11-28T13:02:00.000Z"),
        },
      },
    });
    mocks.storePixFindUnique.mockResolvedValue(null);
  });

  it("returns the persisted receipt only with the coupon of the authenticated store", async () => {
    const request = new NextRequest("https://app.example.test/api/cashier/coupons/abcdefghijklmnopqrstuvwx");
    const response = await GET(request, { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });

    expect(response.status).toBe(200);
    expect(mocks.couponFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { publicCode: "abcdefghijklmnopqrstuvwx", storeId: "store-1" },
    }));
    expect(await response.json()).toMatchObject({
      coupon: { prizeAmountCents: 5000 },
      redemption: {
        payout: {
          status: "PAID",
          receipt: {
            receiptCode: "MVP-12345678901234567890",
            version: 1,
            snapshot: { status: "PAID", method: "GOODS", digitalOnly: false },
          },
        },
      },
    });
  });

  it("does not disclose a coupon outside the authenticated store", async () => {
    mocks.couponFindFirst.mockResolvedValueOnce(null);
    const request = new NextRequest("https://app.example.test/api/cashier/coupons/abcdefghijklmnopqrstuvwx");
    const response = await GET(request, { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });
    expect(response.status).toBe(404);
  });

  it("rejects non-cashier users", async () => {
    mocks.getSessionUser.mockResolvedValueOnce({
      id: "store-admin-1", role: "STORE_ADMIN", status: "ACTIVE", mustChangePassword: false, storeId: "store-1",
    });
    const request = new NextRequest("https://app.example.test/api/cashier/coupons/abcdefghijklmnopqrstuvwx");
    const response = await GET(request, { params: Promise.resolve({ publicCode: "abcdefghijklmnopqrstuvwx" }) });
    expect(response.status).toBe(403);
    expect(mocks.couponFindFirst).not.toHaveBeenCalled();
  });
});
