export const SUPER_SENA_PRIZE_CATEGORIES = ["tens", "hundreds", "milhar", "quina", "sena"] as const;

export type SuperSenaPrizeCategory = (typeof SUPER_SENA_PRIZE_CATEGORIES)[number];
export type SuperSenaPrizeMultipliers = Record<SuperSenaPrizeCategory, number>;

/** v3 remains readable for historical bets; v4 applies the updated default multipliers. */
export const SUPER_SENA_RULE_VERSION = "numeric-six-digit-five-prizes-v4";
const SUPPORTED_SUPER_SENA_RULE_VERSIONS = new Set([
  "numeric-six-digit-five-prizes-v3",
  SUPER_SENA_RULE_VERSION,
]);

export const DEFAULT_SUPER_SENA_MULTIPLIERS: SuperSenaPrizeMultipliers = {
  tens: 10,
  hundreds: 100,
  milhar: 1_000,
  quina: 10_000,
  sena: 100_000,
};

export function parseSuperSenaMultipliers(value: unknown): SuperSenaPrizeMultipliers | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const parsed = {} as SuperSenaPrizeMultipliers;
  for (const category of SUPER_SENA_PRIZE_CATEGORIES) {
    const multiplier = raw[category];
    if (!Number.isSafeInteger(multiplier) || (multiplier as number) < 0 || (multiplier as number) > 1_000_000) return null;
    parsed[category] = multiplier as number;
  }
  return parsed;
}

export function createSuperSenaRuleSnapshot(multipliers: SuperSenaPrizeMultipliers = DEFAULT_SUPER_SENA_MULTIPLIERS) {
  return { version: SUPER_SENA_RULE_VERSION, multipliers: { ...multipliers } };
}

export function readSuperSenaMultipliers(ruleVersion: string, snapshot: unknown): SuperSenaPrizeMultipliers | null {
  if (!SUPPORTED_SUPER_SENA_RULE_VERSIONS.has(ruleVersion) || snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  const value = snapshot as Record<string, unknown>;
  if (value.version !== ruleVersion) return null;
  return parseSuperSenaMultipliers(value.multipliers);
}
