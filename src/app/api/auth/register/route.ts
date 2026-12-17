import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public consumer registration belonged to the retired numeric-game product.
 * Store administrators and terminals are provisioned by the platform/store
 * administration workflows; coupon consumers do not need accounts.
 */
export async function POST(_request: NextRequest) {
  return NextResponse.json(
    { error: "Cadastro público indisponível. O consumidor consulta o cupom pelo QR Code." },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
