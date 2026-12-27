import { describe, expect, it } from "vitest";
import { allocateSuperSenaStake } from "../../domain/super-sena/allocate-number-stake";
import { createSuperSenaRuleSnapshot, SUPER_SENA_RULE_VERSION } from "../../domain/super-sena/numeric-prize-rules";
import { calculateSuperSenaPrizeCents } from "./calculate-number-prize";

function line(numberValue: string, stakeCents = 600) {
  return { numberValue, ...allocateSuperSenaStake(stakeCents), ruleVersion: SUPER_SENA_RULE_VERSION, ruleSnapshot: createSuperSenaRuleSnapshot() };
}

describe("calculateSuperSenaPrizeCents", () => {
  it("pays only Sena on an exact six-digit match", () => expect(calculateSuperSenaPrizeCents(line("123456"), "123456")).toBe(120 * 200_000));
  it("pays only Quina on the final five digits", () => expect(calculateSuperSenaPrizeCents(line("123456"), "923456")).toBe(120 * 20_000));
  it("pays only Milhar on the final four digits", () => expect(calculateSuperSenaPrizeCents(line("123456"), "993456")).toBe(120 * 2_000));
  it("pays only Centena on the final three digits", () => expect(calculateSuperSenaPrizeCents(line("123456"), "999456")).toBe(120 * 200));
  it("pays only Dezena on the final two digits", () => expect(calculateSuperSenaPrizeCents(line("123456"), "999956")).toBe(120 * 20));
  it("does not pay a one-digit-only match", () => expect(calculateSuperSenaPrizeCents(line("123456"), "999996")).toBe(0));
  it("uses the Dezena remainder only for the Dezena prize", () => {
    const wager = line("123456", 103);
    expect(wager.tensCents).toBe(23);
    expect(calculateSuperSenaPrizeCents(wager, "999956")).toBe(460);
    expect(calculateSuperSenaPrizeCents(wager, "999456")).toBe(4_000);
  });
  it("returns zero when no suffix matches", () => expect(calculateSuperSenaPrizeCents(line("123456"), "999994")).toBe(0));
  it("uses leading zeroes literally", () => expect(calculateSuperSenaPrizeCents(line("000007"), "123007")).toBe(120 * 200));
  it("rejects invalid snapshots and allocations", () => {
    const valid = line("123456");
    expect(() => calculateSuperSenaPrizeCents({ ...valid, ruleSnapshot: null }, "123456")).toThrow(/snapshot/i);
    expect(() => calculateSuperSenaPrizeCents({ ...valid, senaCents: -1 }, "123456")).toThrow(/allocation/i);
    expect(() => calculateSuperSenaPrizeCents({ ...valid, tensCents: -1 }, "123456")).toThrow(/allocation/i);
  });
});
