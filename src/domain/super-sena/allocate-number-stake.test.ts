import { describe, expect, it } from "vitest";
import { allocateSuperSenaStake, SUPER_SENA_TICKET_PRICE_CENTS } from "./allocate-number-stake";

describe("allocateSuperSenaStake", () => {
  it("splits the fixed R$5.00 ticket equally across five categories", () => {
    expect(SUPER_SENA_TICKET_PRICE_CENTS).toBe(500);
    expect(allocateSuperSenaStake(500)).toEqual({
      tensCents: 100, hundredsCents: 100, milharCents: 100, quinaCents: 100, senaCents: 100,
    });
  });

  it.each([0, 1, 499, 501, 600, 1_000, 10_000, 100.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects any amount other than exactly 500 cents (%s)",
    value => expect(() => allocateSuperSenaStake(value)).toThrow(/exactly 500 cents/i),
  );
});
