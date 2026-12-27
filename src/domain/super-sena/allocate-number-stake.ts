export type SuperSenaStakeAllocation = {
  tensCents: number;
  hundredsCents: number;
  milharCents: number;
  quinaCents: number;
  senaCents: number;
};

/** A compra do Super Sena é sempre um único bilhete de R$ 5,00. */
export const SUPER_SENA_TICKET_PRICE_CENTS = 500;

/**
 * Rateio fixo do bilhete: R$ 1,00 para cada uma das cinco categorias.
 * Não há cálculo de sobra nem distribuição variável.
 */
export function allocateSuperSenaStake(totalCents: number): SuperSenaStakeAllocation {
  if (totalCents !== SUPER_SENA_TICKET_PRICE_CENTS) {
    throw new Error("Super Sena ticket price must be exactly 500 cents");
  }
  return {
    tensCents: 100,
    hundredsCents: 100,
    milharCents: 100,
    quinaCents: 100,
    senaCents: 100,
  };
}
