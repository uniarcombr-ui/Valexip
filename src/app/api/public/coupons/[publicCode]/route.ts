import { NextRequest, NextResponse } from "next/server";
import { authPrisma } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, public, max-age=0" };

type RouteContext = { params: Promise<{ publicCode: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { publicCode } = await context.params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(publicCode)) {
    return NextResponse.json({ error: "Cupom não encontrado." }, { status: 404, headers });
  }

  try {
    const coupon = await authPrisma.coupon.findUnique({
      where: { publicCode },
      select: {
        publicCode: true,
        status: true,
        prizeModality: true,
        customerRedemptionDeadline: true,
        batch: { select: { status: true, prizePerWinnerCents: true } },
      },
    });
    if (!coupon) return NextResponse.json({ error: "Cupom não encontrado." }, { status: 404, headers });

    return NextResponse.json({
      coupon: {
        code: coupon.publicCode,
        prizeModality: coupon.prizeModality,
        prizeAmountCents: coupon.batch.prizePerWinnerCents,
        status: coupon.status,
        redemptionDeadline: coupon.customerRedemptionDeadline?.toISOString() ?? null,
        batchStatus: coupon.batch.status,
      },
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar o cupom agora. Tente novamente." }, { status: 500, headers });
  }
}
