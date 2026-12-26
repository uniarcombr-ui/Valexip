import { NextRequest, NextResponse } from "next/server";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
const statuses = ["ACTIVE", "WINNER", "REDEEMED", "EXPIRED", "STORE_CLAIMABLE", "STORE_REDEEMED"] as const;

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });

  const params = request.nextUrl.searchParams;
  const status = params.get("status") ?? "";
  const code = (params.get("code") ?? "").trim();
  const storeId = (params.get("storeId") ?? "").trim();
  const page = Math.max(1, Math.min(100000, Number(params.get("page") ?? 1) || 1));
  const limit = Math.max(1, Math.min(100, Number(params.get("limit") ?? 30) || 30));
  if (status && !statuses.includes(status as typeof statuses[number])) {
    return NextResponse.json({ error: "Filtro de situação inválido." }, { status: 400, headers });
  }

  const where = {
    ...(status ? { status: status as typeof statuses[number] } : {}),
    ...(storeId ? { storeId } : {}),
    ...(code ? { publicCode: { contains: code, mode: "insensitive" as const } } : {}),
  };

  try {
    const [total, coupons] = await Promise.all([
      authPrisma.coupon.count({ where }),
      authPrisma.coupon.findMany({
        where,
        orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, publicCode: true, status: true, purchaseAmountCents: true, prizeModality: true,
          issuedAt: true, drawnAt: true, customerRedemptionDeadline: true,
          redeemedAt: true, storeClaimedAt: true,
          store: { select: { id: true, name: true } },
          batch: { select: { sequenceNumber: true, prizePerWinnerCents: true, prizePoolCents: true, bankReservedCents: true, platformShareCents: true, totalCommissionCents: true, prizeRuleVersion: true, status: true } },
          payout: { select: { id: true, kind: true, method: true, status: true, amountCents: true, providerFailureReason: true, requestedAt: true, paidAt: true, updatedAt: true, transferAttempts: { orderBy: { attemptNumber: "asc" }, select: { id: true, attemptNumber: true, status: true, providerStatus: true, providerFailureReason: true, providerTransferId: true, requestedAt: true, paidAt: true, authorizedAt: true, authorizationReason: true, authorizedBy: { select: { username: true } } } } } },
        },
      }),
    ]);

    const now = Date.now();
    return NextResponse.json({
      page, limit, total, pages: Math.ceil(total / limit),
      coupons: coupons.map((coupon) => ({
        ...coupon,
        nearDeadline: coupon.status === "WINNER" && coupon.customerRedemptionDeadline !== null
          && coupon.customerRedemptionDeadline.getTime() <= now + 10 * 24 * 60 * 60 * 1000,
        issuedAt: coupon.issuedAt.toISOString(),
        drawnAt: coupon.drawnAt?.toISOString() ?? null,
        customerRedemptionDeadline: coupon.customerRedemptionDeadline?.toISOString() ?? null,
        redeemedAt: coupon.redeemedAt?.toISOString() ?? null,
        storeClaimedAt: coupon.storeClaimedAt?.toISOString() ?? null,
        batch: coupon.batch ? {
          ...coupon.batch,
          prizePoolCents: coupon.batch.prizePoolCents === null ? null : Number(coupon.batch.prizePoolCents),
          bankReservedCents: coupon.batch.bankReservedCents === null ? null : Number(coupon.batch.bankReservedCents),
          platformShareCents: coupon.batch.platformShareCents === null ? null : Number(coupon.batch.platformShareCents),
          totalCommissionCents: coupon.batch.totalCommissionCents === null ? null : Number(coupon.batch.totalCommissionCents),
        } : null,
        payout: coupon.payout ? {
          ...coupon.payout,
          requestedAt: coupon.payout.requestedAt?.toISOString() ?? null,
          paidAt: coupon.payout.paidAt?.toISOString() ?? null,
          updatedAt: coupon.payout.updatedAt.toISOString(),
          transferAttempts: coupon.payout.transferAttempts.map((attempt) => ({
            ...attempt,
            requestedAt: attempt.requestedAt?.toISOString() ?? null,
            paidAt: attempt.paidAt?.toISOString() ?? null,
            authorizedAt: attempt.authorizedAt?.toISOString() ?? null,
          })),
        } : null,
      })),
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar os cupons." }, { status: 500, headers });
  }
}
