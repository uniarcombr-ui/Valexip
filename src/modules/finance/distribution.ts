export const FINANCIAL_DISTRIBUTION_VERSION = 2;
const MAX_INT = 2_147_483_647;

/**
 * Fixed APE allocation for own products: 40% prize, 40% platform,
 * and the exact remaining cents for the applicable beneficiary (store/event).
 * The two 40% shares use half-up rounding; the beneficiary absorbs the residue.
 */
export function calculateFinancialSharesCents(amountCents: number) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 100 || amountCents > MAX_INT) {
    throw new Error("FINANCIAL_DISTRIBUTION_AMOUNT_INVALID");
  }
  const amount = BigInt(amountCents);
  const prizeShareCents = Number((amount * 4_000n + 5_000n) / 10_000n);
  const platformShareCents = Number((amount * 4_000n + 5_000n) / 10_000n);
  const beneficiaryShareCents = amountCents - prizeShareCents - platformShareCents;
  if (beneficiaryShareCents < 0) throw new Error("FINANCIAL_DISTRIBUTION_INVARIANT");
  return {
    version: FINANCIAL_DISTRIBUTION_VERSION,
    prizeShareCents,
    platformShareCents,
    beneficiaryShareCents,
  };
}
