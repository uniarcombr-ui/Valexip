import { z } from "zod";

export const superSenaNumberSchema = z.string().trim().regex(/^[0-9]{6}$/, "Informe exatamente seis algarismos, de 000000 a 999999.");

export function normalizeSuperSenaNumber(input: string): string {
  return superSenaNumberSchema.parse(input);
}
