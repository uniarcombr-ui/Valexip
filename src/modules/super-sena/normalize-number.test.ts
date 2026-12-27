import { describe, expect, it } from "vitest";
import { normalizeSuperSenaNumber } from "./normalize-number";

describe("normalizeSuperSenaNumber", () => {
  it.each(["000000", "000001", "012345", "999999"])("preserves %s", value => expect(normalizeSuperSenaNumber(value)).toBe(value));
  it.each(["12345", "1234567", "12A456", " 12 456 "])("rejects invalid value %s", value => expect(() => normalizeSuperSenaNumber(value)).toThrow());
});
