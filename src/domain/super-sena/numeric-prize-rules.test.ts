import { describe, expect, it } from "vitest";
import { createSuperSenaRuleSnapshot, DEFAULT_SUPER_SENA_MULTIPLIERS, readSuperSenaMultipliers, SUPER_SENA_RULE_VERSION } from "./numeric-prize-rules";

describe("Super Sena prize rules", () => {
  it("defines the five prize categories and updated default multipliers", () => {
    expect(DEFAULT_SUPER_SENA_MULTIPLIERS).toEqual({ tens: 10, hundreds: 100, milhar: 1_000, quina: 10_000, sena: 100_000 });
  });
  it("creates and reads a versioned immutable-rule snapshot", () => {
    const snapshot = createSuperSenaRuleSnapshot();
    expect(snapshot.version).toBe(SUPER_SENA_RULE_VERSION);
    expect(readSuperSenaMultipliers(snapshot.version, snapshot)).toEqual(snapshot.multipliers);
  });
  it("continues to read v3 snapshots so historical bets retain their original multipliers", () => {
    const historical = {
      version: "numeric-six-digit-five-prizes-v3",
      multipliers: { tens: 20, hundreds: 200, milhar: 2_000, quina: 20_000, sena: 200_000 },
    };
    expect(readSuperSenaMultipliers(historical.version, historical)).toEqual(historical.multipliers);
  });
  it("rejects unsupported, mismatched and malformed snapshots", () => {
    const valid = createSuperSenaRuleSnapshot();
    expect(readSuperSenaMultipliers("numeric-six-digit-v2", { version: "numeric-six-digit-v2", multipliers: { ...valid.multipliers, unit: 6 } })).toBeNull();
    expect(readSuperSenaMultipliers("other", valid)).toBeNull();
    expect(readSuperSenaMultipliers(valid.version, null)).toBeNull();
    expect(readSuperSenaMultipliers(valid.version, { version: valid.version, multipliers: { ...valid.multipliers, sena: -1 } })).toBeNull();
  });
});
