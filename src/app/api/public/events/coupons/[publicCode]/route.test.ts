import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/events/prisma", () => ({
  eventsPrisma: { eventCoupon: { findUnique: mocks.findUnique } },
}));

import { GET } from "./route";

const code = "abcdefghijklmnopqrstuvwx";
const coupon = {
  publicCode: code,
  origin: "FREE",
  status: "ELIGIBLE",
  createdAt: new Date("2026-12-20T10:00:00.000Z"),
  eligibleAt: new Date("2026-12-20T10:00:01.000Z"),
  event: { name: "Evento de teste" },
  occurrence: { name: "Edição de dezembro" },
  occurrencePrize: { name: "Prêmio principal", prizeType: "PRODUCT", declaredValueCents: 50000 },
  group: {
    sequence: 3, status: "OPEN", eligibleCount: 12, targetGroupSize: 100,
    drawResult: null,
  },
};

function request() {
  return new NextRequest("https://app.example.test/api/public/events/coupons/" + code);
}

describe("GET /api/public/events/coupons/[publicCode]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects malformed public codes without querying the database", async () => {
    const response = await GET(new NextRequest("https://app.example.test/api/public/events/coupons/invalid"), {
      params: Promise.resolve({ publicCode: "invalid" }),
    });
    expect(response.status).toBe(404);
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("returns only public event, prize, group and participation fields", async () => {
    mocks.findUnique.mockResolvedValue(coupon);
    const response = await GET(request(), { params: Promise.resolve({ publicCode: code }) });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.coupon).toMatchObject({
      code, origin: "FREE", status: "WAITING_DRAW",
      eventName: "Evento de teste", occurrenceName: "Edição de dezembro",
      prizeName: "Prêmio principal", groupNumber: 3,
      groupEligibleCount: 12, groupTargetSize: 100,
    });
    expect(JSON.stringify(body)).not.toMatch(/password|idempotency|paymentReference|providerPaymentId|issuedByUserId|userId/i);
  });

  it("identifies a winner from the persisted draw result", async () => {
    mocks.findUnique.mockResolvedValue({
      ...coupon,
      status: "ELIGIBLE",
      group: {
        ...coupon.group,
        status: "DRAWN",
        drawResult: {
          drawnAt: new Date("2026-12-20T11:00:00.000Z"),
          winners: [{ position: 1, publicCode: code }],
        },
      },
    });
    const response = await GET(request(), { params: Promise.resolve({ publicCode: code }) });
    expect((await response.json()).coupon).toMatchObject({
      status: "WINNER", prizeValueCents: 50000, drawnAt: "2026-12-20T11:00:00.000Z",
    });
  });

  it("does not expose a pending payment as a valid coupon", async () => {
    mocks.findUnique.mockResolvedValue({ ...coupon, status: "PENDING_PAYMENT" });
    const response = await GET(request(), { params: Promise.resolve({ publicCode: code }) });
    expect(response.status).toBe(404);
  });

  it("returns not-winner only after the group has been drawn", async () => {
    mocks.findUnique.mockResolvedValue({
      ...coupon,
      group: {
        ...coupon.group,
        status: "DRAWN",
        drawResult: { drawnAt: new Date("2026-12-20T11:00:00.000Z"), winners: [{ publicCode: "another-ticket-code-123" }] },
      },
    });
    const response = await GET(request(), { params: Promise.resolve({ publicCode: code }) });
    expect((await response.json()).coupon.status).toBe("NOT_WINNER");
  });
});
