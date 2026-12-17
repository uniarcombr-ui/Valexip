import { describe, expect, it } from "vitest";
import { canRetryStoreBillingQr } from "./store-billing-recovery";

describe("canRetryStoreBillingQr", () => {
  const now = new Date("2026-12-01T12:00:00.000Z");

  it("does not retry a request that is still within the in-progress window", () => {
    expect(canRetryStoreBillingQr({
      status: "PROCESSING",
      lastProviderStatus: "QR_CREATE_ATTEMPT",
      updatedAt: new Date(now.getTime() - 30_000),
      now,
    })).toBe(false);
  });

  it("recovers an abandoned attempt after the in-progress window", () => {
    expect(canRetryStoreBillingQr({
      status: "PROCESSING",
      lastProviderStatus: "QR_CREATE_ATTEMPT",
      updatedAt: new Date(now.getTime() - 120_000),
      now,
    })).toBe(true);
  });

  it("allows an immediate retry after a recorded provider failure", () => {
    expect(canRetryStoreBillingQr({
      status: "PROCESSING",
      lastProviderStatus: "QR_CREATE_FAILED:ASAAS_HTTP_503",
      updatedAt: now,
      now,
    })).toBe(true);
  });

  it("never retries a billing that is no longer open", () => {
    expect(canRetryStoreBillingQr({
      status: "PAID",
      lastProviderStatus: "QR_CREATE_FAILED:ASAAS_HTTP_503",
      updatedAt: new Date(now.getTime() - 120_000),
      now,
    })).toBe(false);
  });
});
