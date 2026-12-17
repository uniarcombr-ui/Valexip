import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createAsaasPixTransfer,
  createAsaasStaticPixQrCode,
  findAsaasTransfersByExternalReference,
  listAsaasPaymentsByExternalReference,
} from "./asaas";

describe("Asaas client", () => {
  beforeEach(() => {
    vi.stubEnv("ASAAS_API_KEY", "asaas-test-key");
    vi.stubEnv("ASAAS_BASE_URL", "https://api-sandbox.asaas.com/v3");
    vi.stubEnv("ASAAS_PIX_KEY", "platform-pix-key");
    vi.stubGlobal("fetch", vi.fn());
  });

  it("creates a Pix transfer with cents converted to BRL and a neutral project description", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      id: "trf-123", status: "PENDING",
    }), { status: 200, headers: { "content-type": "application/json" } }));

    const result = await createAsaasPixTransfer({
      amountCents: 12345,
      pixKey: "(77) 99999-0000",
      pixKeyType: "PHONE",
      externalReference: "coupon-prize-coupon_123",
    });

    expect(result.id).toBe("trf-123");
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("https://api-sandbox.asaas.com/v3/transfers");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      value: 123.45,
      pixAddressKey: "77999990000",
      pixAddressKeyType: "PHONE",
      operationType: "PIX",
      description: "MEU VALE PIX",
      externalReference: "coupon-prize-coupon_123",
    });
  });

  it.each(["77999990000", "5577999990000", "+55 (77) 99999-0000"])(
    "normalizes Brazilian phone Pix keys to DDD plus number before sending to Asaas (%s)",
    async (pixKey) => {
      vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
        id: "trf-phone", status: "PENDING",
      }), { status: 200, headers: { "content-type": "application/json" } }));
      await createAsaasPixTransfer({
        amountCents: 1000, pixKey, pixKeyType: "PHONE", externalReference: "phone-normalization",
      });
      const [, init] = vi.mocked(fetch).mock.calls[0];
      expect(JSON.parse(String(init?.body))).toMatchObject({
        pixAddressKey: "77999990000",
        pixAddressKeyType: "PHONE",
      });
    },
  );

  it("creates a static Pix QR code with an explicit reference", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      id: "qr-123", payload: "pix-payload", encodedImage: "base64-image",
    }), { status: 200, headers: { "content-type": "application/json" } }));

    const result = await createAsaasStaticPixQrCode({
      amountCents: 5000,
      externalReference: "store-invoice-store_123-period_1",
      description: "Liquidação MEU VALE PIX",
    });

    expect(result.externalReference).toBe("store-invoice-store_123-period_1");
    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(init?.body))).toMatchObject({
      value: 50,
      addressKey: "platform-pix-key",
      externalReference: "store-invoice-store_123-period_1",
      allowsMultiplePayments: false,
    });
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("expirationSeconds");
  });

  it("returns only exact external-reference matches and paginates", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: Array.from({ length: 100 }, (_, index) => ({
          id: "trf-" + index, externalReference: "other-" + index,
        })),
        hasMore: true,
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: [
          { id: "trf-exact", externalReference: "prize_batch_456", status: "DONE" },
          { id: "trf-prefix", externalReference: "prize_batch_456_other", status: "DONE" },
        ],
        hasMore: false,
      }), { status: 200 }));

    const matches = await findAsaasTransfersByExternalReference({
      externalReference: "prize_batch_456",
      requestedAt: new Date("2026-11-17T12:00:00.000Z"),
    });

    expect(matches).toEqual([
      { id: "trf-exact", externalReference: "prize_batch_456", status: "DONE" },
    ]);
    expect(String(vi.mocked(fetch).mock.calls[1]?.[0])).toContain("offset=100");
  });

  it("recovers exact Asaas payments by external reference when the QR response was not saved", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: [
          { id: "pay-exact", externalReference: "store-cycle-9", billingType: "PIX", status: "RECEIVED", value: 50 },
          { id: "pay-prefix", externalReference: "store-cycle-90", billingType: "PIX", status: "RECEIVED", value: 50 },
        ],
        hasMore: false,
      }), { status: 200, headers: { "content-type": "application/json" } }));

    const matches = await listAsaasPaymentsByExternalReference("store-cycle-9");
    expect(matches).toEqual([
      { id: "pay-exact", externalReference: "store-cycle-9", billingType: "PIX", status: "RECEIVED", value: 50 },
    ]);
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toContain("externalReference=store-cycle-9");
  });

  it("rejects invalid amounts and references before making requests", async () => {
    await expect(createAsaasPixTransfer({
      amountCents: 0, pixKey: "key", pixKeyType: "EVP", externalReference: "ref",
    })).rejects.toThrow("ASAAS_TRANSFER_AMOUNT_INVALID");
    await expect(createAsaasStaticPixQrCode({
      amountCents: 100, externalReference: " ", description: "x",
    })).rejects.toThrow("ASAAS_QR_REFERENCE_INVALID");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires an explicit Asaas environment URL instead of defaulting to production", async () => {
    vi.stubEnv("ASAAS_BASE_URL", "");
    await expect(createAsaasPixTransfer({
      amountCents: 100, pixKey: "key", pixKeyType: "EVP", externalReference: "ref",
    })).rejects.toThrow("ASAAS_BASE_URL_MISSING");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects non-official Asaas API hosts before sending credentials", async () => {
    vi.stubEnv("ASAAS_BASE_URL", "https://example.test/v3");
    await expect(createAsaasPixTransfer({
      amountCents: 100, pixKey: "key", pixKeyType: "EVP", externalReference: "ref",
    })).rejects.toThrow("ASAAS_BASE_URL_INVALID");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails closed when provider requests fail", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("{}", { status: 503 }));
    await expect(createAsaasPixTransfer({
      amountCents: 100, pixKey: "key", pixKeyType: "EVP", externalReference: "ref",
    })).rejects.toThrow("ASAAS_HTTP_503");
  });

  it("preserves Asaas validation details and HTTP status for safe rejection handling", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      errors: [{ code: "invalid_action", description: "Saldo insuficiente para realizar a operação." }],
    }), { status: 400, headers: { "content-type": "application/json" } }));

    try {
      await createAsaasPixTransfer({
        amountCents: 100, pixKey: "key", pixKeyType: "EVP", externalReference: "ref",
      });
      throw new Error("Expected Asaas request to fail");
    } catch (error) {
      expect(error).toMatchObject({
        message: "ASAAS_HTTP_400",
        status: 400,
        providerCode: "invalid_action",
        providerMessage: "Saldo insuficiente para realizar a operação.",
      });
    }
  });
});
