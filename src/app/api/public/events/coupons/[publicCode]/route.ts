import { NextRequest, NextResponse } from "next/server";
import { eventsPrisma } from "@/lib/events/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, public, max-age=0" };
type RouteContext = { params: Promise<{ publicCode: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { publicCode } = await context.params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(publicCode)) {
    return NextResponse.json({ error: "Título de Capitalização não encontrado." }, { status: 404, headers });
  }

  try {
    const coupon = await eventsPrisma.eventCoupon.findUnique({
      where: { publicCode },
      select: {
        publicCode: true,
        origin: true,
        status: true,
        createdAt: true,
        eligibleAt: true,
        occurrence: { select: { name: true } },
        event: { select: { name: true } },
        occurrencePrize: {
          select: { name: true, prizeType: true, declaredValueCents: true },
        },
        group: {
          select: {
            sequence: true,
            status: true,
            eligibleCount: true,
            targetGroupSize: true,
            drawResult: {
              select: { drawnAt: true, winners: true },
            },
          },
        },
      },
    });

    // A pending payment is never a valid participation and must not be presented as a ticket.
    if (!coupon || coupon.status === "PENDING_PAYMENT" || coupon.status === "CANCELLED" || coupon.status === "REFUNDED") {
      return NextResponse.json({ error: "Título de Capitalização não encontrado." }, { status: 404, headers });
    }

    const winners = Array.isArray(coupon.group.drawResult?.winners)
      ? coupon.group.drawResult.winners as Array<{ publicCode?: unknown }>
      : [];
    const isWinner = coupon.status === "WINNER"
      || winners.some((winner) => winner && winner.publicCode === coupon.publicCode);
    const resultStatus = coupon.status === "REDEEMED"
      ? "REDEEMED"
      : isWinner
        ? "WINNER"
        : coupon.group.status === "DRAWN"
          ? "NOT_WINNER"
          : "WAITING_DRAW";

    return NextResponse.json({
      coupon: {
        code: coupon.publicCode,
        origin: coupon.origin,
        status: resultStatus,
        eventName: coupon.event.name,
        occurrenceName: coupon.occurrence.name,
        prizeName: coupon.occurrencePrize.name,
        prizeType: coupon.occurrencePrize.prizeType,
        prizeValueCents: isWinner ? coupon.occurrencePrize.declaredValueCents : null,
        groupNumber: coupon.group.sequence,
        groupStatus: coupon.group.status,
        groupEligibleCount: coupon.group.eligibleCount,
        groupTargetSize: coupon.group.targetGroupSize,
        issuedAt: coupon.createdAt.toISOString(),
        eligibleAt: coupon.eligibleAt?.toISOString() ?? null,
        drawnAt: coupon.group.drawResult?.drawnAt.toISOString() ?? null,
      },
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar o Título de Capitalização agora. Tente novamente." }, { status: 500, headers });
  }
}
