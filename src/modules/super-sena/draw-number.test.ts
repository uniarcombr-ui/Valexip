import { describe, expect, it } from "vitest";
import { drawSuperSenaNumber } from "./draw-number";

describe("drawSuperSenaNumber", () => {
  it("preserves leading zeroes", () => expect(drawSuperSenaNumber(() => 7)).toBe("000007"));
  it("supports the upper boundary", () => expect(drawSuperSenaNumber(() => 999_999)).toBe("999999"));
  it("uses exactly the one-million-value range", () => {
    let requestedRange = 0;
    drawSuperSenaNumber(maxExclusive => { requestedRange = maxExclusive; return 0; });
    expect(requestedRange).toBe(1_000_000);
  });
});
