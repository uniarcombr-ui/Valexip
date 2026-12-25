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

import { POST } from "./route";

function request(authorization?: string) {
  return new NextRequest("https://example.test/api/internal/round-scheduler", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

describe("POST /api/internal/round-scheduler — coupon maintenance only", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ROUND_SCHEDULER_SECRET", "test-secret-long-enough");
    mocks.queryRaw.mockResolvedValue([]);
    mocks.auditCreate.mockResolvedValue({});\n    mocks.awardFindMany.mockResolvedValue([]);\n    mocks.eventAuditCreate.mockResolvedValue({});\n    mocks.awardUpdateMany.mockResolvedValue({ count: 1 });\n    mocks.eventTransaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>\n      callback({ $queryRaw: mocks.eventQueryRaw, eventPrizeAward: { updateMany: mocks.awardUpdateMany }, eventAuditEvent: { create: mocks.eventAuditCreate } }),\n    );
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
});
