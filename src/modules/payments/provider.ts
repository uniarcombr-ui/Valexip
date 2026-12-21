import "server-only";
import { asaasPixProvider } from "@/modules/payments/asaas-provider";
import type { PixProvider } from "@/modules/payments/provider-contract";

export type PixProviderName = "ASAAS";

const providers: Record<PixProviderName, PixProvider> = {
  ASAAS: asaasPixProvider,
};

/**
 * Resolves the configured Pix provider without leaking provider SDK details
 * into billing and business-rule modules. Efí is intentionally unavailable
 * until its adapter, webhook verification and reconciliation are implemented.
 */
export function getPixProvider(): PixProvider {
  const configured = (process.env.PIX_PAYMENT_PROVIDER?.trim().toUpperCase() || "ASAAS");
  if (!(configured in providers)) {
    throw new Error("PIX_PAYMENT_PROVIDER_UNSUPPORTED");
  }
  return providers[configured as PixProviderName];
}
