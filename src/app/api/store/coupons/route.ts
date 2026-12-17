import { NextRequest, NextResponse } from "next/server";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
const statuses = ["ACTIVE", "WINNER", "REDEEMED", "EXPIRED", "STORE_CLAIMABLE", "STORE_REDEEMED"] as const;

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "STORE_ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });

  try {
    const store = await authPrisma.store.findUnique({
      where: { adminUserId: user.id },
      select: { id: true },
    });
    if (!store) return NextResponse.json({ error: "Loja não encontrada." }, { status: 404, headers });

    const params = request.nextUrl.searchParams;
    const status = params.get("status") ?? "";
    const code = (params.get("code") ?? "").trim();
    const page = Math.max(1, Math.min(100000, Number(params.get("page") ?? 1) || 1));
    const limit = Math.max(1, Math.min(100, Number(params.get("limit") ?? 30) || 30));
    if (status && !statuses.includes(status as typeof statuses[number])) {
      return NextResponse.json({ error: "Filtro de situação inválido." }, { status: 400, headers });
    }

    const where = {
      storeId: store.id,
      ...(status ? { status: status as typeof statuses[number] } : {}),
      ...(code ? { publicCode: { contains: code, mode: "insensitive" as const } } : {}),
    };
    const [total, coupons] = await Promise.all([
      authPrisma.coupon.count({ where }),
      authPrisma.coupon.findMany({
        where,
        orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, publicCode: true, status: true, purchaseAmountCents: true,
          issuedAt: true, drawnAt: true, customerRedemptionDeadline: true,
          redeemedAt: true, storeClaimedAt: true,
          issuedBy: { select: { username: true } },
          batch: { select: { sequenceNumber: true, prizePerWinnerCents: true, status: true } },
          payout: { select: { method: true, status: true, amountCents: true, providerFailureReason: true, paidAt: true, updatedAt: true } },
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
        payout: coupon.payout ? {
          ...coupon.payout,
          paidAt: coupon.payout.paidAt?.toISOString() ?? null,
          updatedAt: coupon.payout.updatedAt.toISOString(),
        } : null,
      })),
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar o histórico da loja." }, { status: 500, headers });
  }
}
