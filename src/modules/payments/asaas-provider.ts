import "server-only";
import { createAsaasStaticPixQrCode } from "@/modules/payments/asaas";
import type { PixProvider } from "@/modules/payments/provider-contract";

export const asaasPixProvider: PixProvider = {
  name: "ASAAS",
  async createCharge(input) {
    const qr = await createAsaasStaticPixQrCode(input);
    return {
      id: qr.id,
      payload: qr.payload,
      encodedImage: qr.encodedImage,
      externalReference: qr.externalReference,
    };
  },
};
