import { readSuperSenaMultipliers, type SuperSenaPrizeCategory } from "../../domain/super-sena/numeric-prize-rules";
import { normalizeSuperSenaNumber } from "./normalize-number";

export type SuperSenaSettlementLine = {
  numberValue: string;
  tensCents: number;
  hundredsCents: number;
  milharCents: number;
  quinaCents: number;
  senaCents: number;
  ruleVersion: string;
  ruleSnapshot: unknown;
};

const ALLOCATION_FIELD: Record<SuperSenaPrizeCategory, keyof Pick<SuperSenaSettlementLine, "tensCents" | "hundredsCents" | "milharCents" | "quinaCents" | "senaCents">> = {
  tens: "tensCents",
  hundreds: "hundredsCents",
  milhar: "milharCents",
  quina: "quinaCents",
  sena: "senaCents",
};

/** Paga somente a categoria de maior precisão acertada para cada palpite. */
export function calculateSuperSenaPrizeCents(line: SuperSenaSettlementLine, drawnNumber: string): number {
  const bet = normalizeSuperSenaNumber(line.numberValue);
  const drawn = normalizeSuperSenaNumber(drawnNumber);
  const multipliers = readSuperSenaMultipliers(line.ruleVersion, line.ruleSnapshot);
  if (!multipliers) throw new Error("Stored Super Sena prize rule snapshot is invalid.");

  const matches: Array<{ category: SuperSenaPrizeCategory; matched: boolean }> = [
    { category: "sena", matched: bet === drawn },
    { category: "quina", matched: bet.slice(-5) === drawn.slice(-5) },
    { category: "milhar", matched: bet.slice(-4) === drawn.slice(-4) },
    { category: "hundreds", matched: bet.slice(-3) === drawn.slice(-3) },
    { category: "tens", matched: bet.slice(-2) === drawn.slice(-2) },
  ];
  const winningCategory = matches.find(({ matched }) => matched)?.category;
  if (!winningCategory) return 0;

  const allocations = Object.values(ALLOCATION_FIELD).map((field) => line[field]);
  if (allocations.some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
    throw new Error("Stored Super Sena category allocation is invalid.");
  }
  const totalStakeCents = allocations.reduce((total, amount) => total + amount, 0);
  if (!Number.isSafeInteger(totalStakeCents) || totalStakeCents < 100) {
    throw new Error("Stored Super Sena stake is invalid.");
  }
  const prize = line[ALLOCATION_FIELD[winningCategory]] * multipliers[winningCategory];
  if (!Number.isSafeInteger(prize) || prize > 2_147_483_647) {
    throw new Error("Super Sena prize exceeds the database integer range.");
  }
  return prize;
}
