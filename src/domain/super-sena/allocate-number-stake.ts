export type SuperSenaStakeAllocation = {
  tensCents: number;
  hundredsCents: number;
  milharCents: number;
  quinaCents: number;
  senaCents: number;
};

/** A compra do Super Sena é sempre um único bilhete de R$ 5,00. */
export const SUPER_SENA_TICKET_PRICE_CENTS = 500;

/** Divide o preço fixo em cinco partes iguais; eventual sobra vai para Dezena. */
export function allocateSuperSenaStake(totalCents: number): SuperSenaStakeAllocation {
  if (totalCents !== SUPER_SENA_TICKET_PRICE_CENTS) {
    throw new Error("Super Sena ticket price must be exactly 500 cents");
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
