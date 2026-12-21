import "server-only";

export type PixChargeRequest = {
  amountCents: number;
  externalReference: string;
  description: string;
};

export type PixCharge = {
  id: string;
  payload: string;
  encodedImage: string;
  externalReference: string;
};

export type PixProvider = {
  readonly name: string;
  createCharge(input: PixChargeRequest): Promise<PixCharge>;
};

