import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

describe("POST /api/auth/register", () => {
  it("disables public player registration and directs consumers to public coupon lookup", async () => {
    const request = new NextRequest("https://example.test/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://example.test", host: "example.test" },
      body: JSON.stringify({ username: "new-user", password: "a-long-password" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({
      error: "Cadastro público indisponível. O consumidor consulta o cupom pelo QR Code.",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
