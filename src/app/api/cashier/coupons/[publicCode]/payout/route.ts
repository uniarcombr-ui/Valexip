import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Prize redemption is exclusively public through the customer's own QR-code page. */
export async function POST(_request: NextRequest) {
  return NextResponse.json({
    error: "O resgate de prêmios não é realizado pela maquininha. O ganhador deve ler o QR Code no próprio celular e informar sua chave Pix.",
  }, {
    status: 410,
    headers: { "Cache-Control": "no-store, private" },
  });
}
