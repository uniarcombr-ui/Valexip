import { describe, expect, it } from "vitest";
import { allocateSuperSenaStake } from "./allocate-number-stake";

describe("allocateSuperSenaStake", () => {
  it("splits the R$5.00 minimum stake equally across five categories", () => {
    expect(allocateSuperSenaStake(500)).toEqual({ tensCents: 100, hundredsCents: 100, milharCents: 100, quinaCents: 100, senaCents: 100 });
  });
  it("assigns every remainder cent only to Dezena", () => {
    expect(allocateSuperSenaStake(501)).toEqual({ tensCents: 101, hundredsCents: 100, milharCents: 100, quinaCents: 100, senaCents: 100 });
    expect(allocateSuperSenaStake(503)).toEqual({ tensCents: 103, hundredsCents: 100, milharCents: 100, quinaCents: 100, senaCents: 100 });
  });
  it("preserves every cent for a range of valid stakes", () => {
    for (let totalCents = 500; totalCents <= 1_000; totalCents += 1) {
      const allocation = allocateSuperSenaStake(totalCents);
      expect(Object.values(allocation).reduce((sum, value) => sum + value, 0)).toBe(totalCents);
    }
  });
  it.each([0, 499, 100.5, Number.MAX_SAFE_INTEGER + 1])("rejects invalid total %s", value => {
    expect(() => allocateSuperSenaStake(value)).toThrow(/at least 500 cents/i);
  });
});
