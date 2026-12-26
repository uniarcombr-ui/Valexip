import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  auditCreate: vi.fn(),
  awardFindMany: vi.fn(),
  awardUpdateMany: vi.fn(),
  eventAuditCreate: vi.fn(),
  eventTransaction: vi.fn(),
  eventQueryRaw: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({
  authPrisma: { $queryRaw: mocks.queryRaw, $transaction: mocks.transaction },
}));
vi.mock("@/lib/events/prisma", () => ({
  eventsPrisma: {
    eventPrizeAward: { findMany: mocks.awardFindMany },
    $transaction: mocks.eventTransaction,
  },
}));

import { POST } from "./route";

function request(authorization?: string) {
  return new NextRequest("https://example.test/api/internal/round-scheduler", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

describe("POST /api/internal/round-scheduler — benefits and Events maintenance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ROUND_SCHEDULER_SECRET", "test-secret-long-enough");
    mocks.queryRaw.mockResolvedValue([]);
    mocks.auditCreate.mockResolvedValue({});
    mocks.awardFindMany.mockResolvedValue([]);
    mocks.eventAuditCreate.mockResolvedValue({});
    mocks.awardUpdateMany.mockResolvedValue({ count: 1 });
    mocks.eventTransaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({ $queryRaw: mocks.eventQueryRaw, eventPrizeAward: { updateMany: mocks.awardUpdateMany }, eventAuditEvent: { create: mocks.eventAuditCreate } }),
    );
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({ $queryRaw: mocks.queryRaw, auditEvent: { create: mocks.auditCreate } }),
    );
  });

  it("rejects missing and invalid scheduler credentials", async () => {
    expect((await POST(request() as never)).status).toBe(401);
    expect((await POST(request("Bearer wrong-secret") as never)).status).toBe(401);
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("does nothing when no consumer redemptions have reached 30 days", async () => {
    const response = await POST(request("Bearer test-secret-long-enough") as never);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      couponRedemptionsExpired: 0,
      eventPrizeAwardsExpired: 0,
      failures: 0,
      errorDetails: [],
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("moves expired winning coupons to the originating store and records the audit event", async () => {
    const deadline = new Date("2026-10-01T12:00:00.000Z");
    mocks.queryRaw
      .mockResolvedValueOnce([{ id: "coupon-expired-1" }])
      .mockResolvedValueOnce([{ id: "coupon-expired-1", storeId: "store-1", deadline }]);

    const response = await POST(request("Bearer test-secret-long-enough") as never);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, couponRedemptionsExpired: 1, failures: 0 });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: "COUPON_CUSTOMER_REDEMPTION_EXPIRED",
        entityType: "Coupon",
        entityId: "coupon-expired-1",
        metadata: expect.objectContaining({ storeId: "store-1", storeOfOriginRetainsClaimRight: true }),
      }),
    }));
  });

  it("reports individual expiration failures without stopping the maintenance run", async () => {
    mocks.queryRaw.mockResolvedValueOnce([{ id: "coupon-expired-failure" }]);
    mocks.transaction.mockRejectedValueOnce(new Error("temporary database failure"));
    const response = await POST(request("Bearer test-secret-long-enough") as never);
    expect(response.status).toBe(207);
    expect(await response.json()).toMatchObject({
      ok: false,
      couponRedemptionsExpired: 0,
      failures: 1,
      errorDetails: [{ stage: "coupon_redemption_expiration", entityId: "coupon-expired-failure" }],
    });
  });

  it("expires pending event awards after seven days and records an audit event", async () => {
    const expiresAt = new Date("2026-12-17T12:00:00.000Z");
    mocks.awardFindMany.mockResolvedValueOnce([{
      id: "award-expired-1",
      couponId: "event-coupon-1",
      occurrenceId: "occurrence-1",
      occurrencePrizeId: "prize-1",
      expiresAt,
    }]);
    mocks.eventQueryRaw.mockResolvedValueOnce([{ id: "award-expired-1" }]);

    const response = await POST(request("Bearer test-secret-long-enough") as never);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, eventPrizeAwardsExpired: 1, failures: 0 });
    expect(mocks.awardUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "award-expired-1", status: "PENDING" }),
      data: { status: "EXPIRED" },
    }));
    expect(mocks.eventAuditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: "EVENT_PRIZE_AWARD_EXPIRED",
        entityType: "EventPrizeAward",
        entityId: "award-expired-1",
      }),
    }));
  });

  it("does not process when no pending expired awards are returned", async () => {
    mocks.awardFindMany.mockResolvedValueOnce([]);
    const response = await POST(request("Bearer test-secret-long-enough") as never);
    expect(response.status).toBe(200);
    expect(mocks.awardFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: "PENDING", expiresAt: { lte: expect.any(Date) } },
    }));
    expect(mocks.eventTransaction).not.toHaveBeenCalled();
  });

  it("does not count an award when its expiration transaction fails to commit", async () => {
    const expiresAt = new Date("2026-12-17T12:00:00.000Z");
    mocks.awardFindMany.mockResolvedValueOnce([{
      id: "award-commit-failure",
      couponId: "event-coupon-commit-failure",
      occurrenceId: "occurrence-1",
      occurrencePrizeId: "prize-1",
      expiresAt,
    }]);
    mocks.eventQueryRaw.mockResolvedValueOnce([{ id: "award-commit-failure" }]);
    mocks.eventTransaction.mockImplementationOnce(async (callback: (tx: unknown) => Promise<unknown>) => {
      await callback({
        $queryRaw: mocks.eventQueryRaw,
        eventPrizeAward: { updateMany: mocks.awardUpdateMany },
        eventAuditEvent: { create: mocks.eventAuditCreate },
      });
      throw new Error("commit failure");
    });

    const response = await POST(request("Bearer test-secret-long-enough") as never);
    expect(response.status).toBe(207);
    expect(await response.json()).toMatchObject({
      ok: false,
      eventPrizeAwardsExpired: 0,
      failures: 1,
      errorDetails: [{ stage: "event_prize_award_expiration", entityId: "award-commit-failure" }],
    });
    expect(mocks.eventAuditCreate).toHaveBeenCalled();
  });

});
