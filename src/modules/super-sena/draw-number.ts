import { randomInt } from "node:crypto";

export type SuperSenaRandomInteger = (maxExclusive: number) => number;

/** Sorteia uniformemente um valor de seis algarismos e preserva zeros à esquerda. */
export function drawSuperSenaNumber(nextInt: SuperSenaRandomInteger = randomInt): string {
  return nextInt(1_000_000).toString().padStart(6, "0");
}
