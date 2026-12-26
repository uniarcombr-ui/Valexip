import { describe, expect, it } from "vitest";
import { calculateFinancialSharesCents, FINANCIAL_DISTRIBUTION_VERSION } from "./distribution";

describe("APE financial distribution policy", () => {
  it("uses policy version 2 and allocates 40/40/20 in cents", () => {
    expect(FINANCIAL_DISTRIBUTION_VERSION).toBe(2);
    expect(calculateFinancialSharesCents(100)).toEqual({
      version: 2, prizeShareCents: 40, platformShareCents: 40, beneficiaryShareCents: 20,
    });
  });

  it.each([101, 9999, 12345, 2_147_483_647])("reconciles every cent for amount %i", (amount) => {
    const shares = calculateFinancialSharesCents(amount);
    expect(shares.prizeShareCents + shares.platformShareCents + shares.beneficiaryShareCents).toBe(amount);
    expect(shares.beneficiaryShareCents).toBeGreaterThanOrEqual(0);
  });

  it("rejects values outside the supported coupon amount range", () => {
    expect(() => calculateFinancialSharesCents(99)).toThrow("FINANCIAL_DISTRIBUTION_AMOUNT_INVALID");
    expect(() => calculateFinancialSharesCents(2_147_483_648)).toThrow("FINANCIAL_DISTRIBUTION_AMOUNT_INVALID");
  });
});
