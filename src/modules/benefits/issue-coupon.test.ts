import { describe, expect, it } from "vitest";
import { calculateFinancialSharesCents, calculatePrizeAllocationCents, calculatePlatformFeeCents, chooseDistinct, resolveStoreCommissionRate } from "./issue-coupon";

describe("fixed 40/40/20 financial allocation", () => {
  it.each([
    [100, 40, 40, 20],
    [101, 40, 40, 21],
    [12345, 4938, 4938, 2469],
    [9999, 4000, 4000, 1999],
  ])("splits %i cents into prize/platform/store shares", (amount, prize, platform, store) => {
    const shares = calculateFinancialSharesCents(amount);
    expect(shares).toEqual({ version: 2, prizeShareCents: prize, platformShareCents: platform, beneficiaryShareCents: store });
    expect(shares.prizeShareCents + shares.platformShareCents + shares.beneficiaryShareCents).toBe(amount);
  });

  it("rejects invalid gross amounts", () => {
    expect(() => calculateFinancialSharesCents(99)).toThrow("FINANCIAL_DISTRIBUTION_AMOUNT_INVALID");
    expect(() => calculateFinancialSharesCents(0)).toThrow("COUPON_FINANCIAL_ALLOCATION_INPUT_INVALID");
  });
});

describe("resolveStoreCommissionRate", () => {
  it("always resolves to the fixed platform share, ignoring the legacy store setting", () => {
    expect(resolveStoreCommissionRate(100, 500)).toBe(4000);
    expect(resolveStoreCommissionRate(2000, 250)).toBe(4000);
    expect(resolveStoreCommissionRate(10000, 10000)).toBe(4000);
  });
});

describe("calculatePlatformFeeCents", () => {
  it("calculates the fixed 40 percent platform share", () => {
    expect(calculatePlatformFeeCents(10000, 500)).toBe(4000);
    expect(calculatePlatformFeeCents(12345, 250)).toBe(4938);
  });
});

describe("chooseDistinct coupon winners", () => {
  it("selects the requested number of distinct coupons without replacement", () => {
    const members = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
    const winners = chooseDistinct(members, 3);
    expect(winners).toHaveLength(3);
    expect(new Set(winners.map((winner) => winner.id)).size).toBe(3);
    expect(winners.every((winner) => members.some((member) => member.id === winner.id))).toBe(true);
  });
  it("rejects winner counts outside the batch size", () => {
    expect(() => chooseDistinct([{ id: "only" }], 2)).toThrow("COUPON_DRAW_WINNER_COUNT_INVALID");
    expect(() => chooseDistinct([{ id: "only" }], 0)).toThrow("COUPON_DRAW_WINNER_COUNT_INVALID");
  });
});

describe("calculatePrizeAllocationCents", () => {
  it("allocates the prize pool among the winners and bank reserve, preserving other shares", () => {
    expect(calculatePrizeAllocationCents(8000n, 8000n, 4000n, 1)).toEqual({
      totalCommissionCents: 8000n, prizePoolCents: 8000n, platformShareCents: 8000n,
      storeShareCents: 4000n, bankReservedCents: 4000n, prizePerWinnerCents: 4000,
    });
  });
  it("assigns all integer-division remainder to the bank", () => {
    const allocation = calculatePrizeAllocationCents(20008n, 20008n, 10004n, 2);
    expect(allocation.prizePerWinnerCents).toBe(6669);
    expect(allocation.bankReservedCents).toBe(6670n);
    expect(allocation.bankReservedCents + 2n * BigInt(allocation.prizePerWinnerCents)).toBe(allocation.prizePoolCents);
  });
  it("rejects insufficient funds and invalid input", () => {
    expect(() => calculatePrizeAllocationCents(0n, 0n, 0n, 1)).toThrow("COUPON_BATCH_PRIZE_POOL_INSUFFICIENT");
    expect(() => calculatePrizeAllocationCents(-1n, 0n, 0n, 1)).toThrow("COUPON_PRIZE_ALLOCATION_INPUT_INVALID");
    expect(() => calculatePrizeAllocationCents(100n, 0n, 0n, 0)).toThrow("COUPON_PRIZE_ALLOCATION_INPUT_INVALID");
  });
});
