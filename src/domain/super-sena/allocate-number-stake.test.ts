import { describe, expect, it } from "vitest";
import { allocateSuperSenaStake } from "./allocate-number-stake";

describe("allocateSuperSenaStake", () => {
  it("splits R$1.00 equally across five categories", () => {
    expect(allocateSuperSenaStake(100)).toEqual({ tensCents: 20, hundredsCents: 20, milharCents: 20, quinaCents: 20, senaCents: 20 });
  });
  it("assigns every remainder cent only to Dezena", () => {
    expect(allocateSuperSenaStake(101)).toEqual({ tensCents: 21, hundredsCents: 20, milharCents: 20, quinaCents: 20, senaCents: 20 });
    expect(allocateSuperSenaStake(103)).toEqual({ tensCents: 23, hundredsCents: 20, milharCents: 20, quinaCents: 20, senaCents: 20 });
  });
  it("preserves every cent for a range of stakes", () => {
    for (let totalCents = 100; totalCents <= 1_000; totalCents += 1) {
      const allocation = allocateSuperSenaStake(totalCents);
      expect(Object.values(allocation).reduce((sum, value) => sum + value, 0)).toBe(totalCents);
    }
  });
  it.each([0, 99, 100.5, Number.MAX_SAFE_INTEGER + 1])("rejects invalid total %s", value => {
    expect(() => allocateSuperSenaStake(value)).toThrow(/at least 100 cents/i);
  });
});
