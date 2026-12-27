export type SuperSenaStakeAllocation = {
  tensCents: number;
  hundredsCents: number;
  milharCents: number;
  quinaCents: number;
  senaCents: number;
};

/** Divide a aposta única em cinco partes iguais; eventual sobra vai para Dezena. */
export function allocateSuperSenaStake(totalCents: number): SuperSenaStakeAllocation {
  if (!Number.isSafeInteger(totalCents) || totalCents < 500) {
    throw new Error("Super Sena stake must be a safe integer of at least 500 cents");
  }
  const baseCents = Math.floor(totalCents / 5);
  const remainderCents = totalCents % 5;
  return {
    tensCents: baseCents + remainderCents,
    hundredsCents: baseCents,
    milharCents: baseCents,
    quinaCents: baseCents,
    senaCents: baseCents,
  };
}
