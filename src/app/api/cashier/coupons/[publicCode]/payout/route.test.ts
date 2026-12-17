import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

describe("cashier coupon payout route", () => {
  function request(body: unknown) {
    return new NextRequest("https://app.example.test/api/cashier/coupons/abcdefghijklmnopqrstuvwx/payout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("permanently blocks prize payouts through the cashier", async () => {
    const response = await POST(request({ method: "PIX" }));
    expect(response.status).toBe(410);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({
      error: "O resgate de prêmios não é realizado pela maquininha. O ganhador deve ler o QR Code no próprio celular e informar sua chave Pix.",
    });
  });

  it("does not create a payout for legacy goods redemption requests", async () => {
    const response = await POST(request({ method: "GOODS" }));
    expect(response.status).toBe(410);
  });

  it("does not create a payout for abandoned-prize store claims", async () => {
    const response = await POST(request({ kind: "STORE_EXPIRED_CLAIM" }));
    expect(response.status).toBe(410);
  });
});
