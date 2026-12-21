import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("Pix provider selection", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("PIX_PAYMENT_PROVIDER", "ASAAS");
  });

  it("uses Asaas as the compatibility default when no provider is configured", async () => {
    vi.stubEnv("PIX_PAYMENT_PROVIDER", "");
    const { getPixProvider } = await import("./provider");
    expect(getPixProvider().name).toBe("ASAAS");
  });

  it("selects the configured Asaas adapter", async () => {
    const { getPixProvider } = await import("./provider");
    expect(getPixProvider().name).toBe("ASAAS");
  });

  it("fails closed for providers without a completed adapter", async () => {
    vi.stubEnv("PIX_PAYMENT_PROVIDER", "EFI");
    const { getPixProvider } = await import("./provider");
    expect(() => getPixProvider()).toThrow("PIX_PAYMENT_PROVIDER_UNSUPPORTED");
  });
});
