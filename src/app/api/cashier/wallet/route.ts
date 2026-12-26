import { NextRequest, NextResponse } from "next/server";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "CASHIER" || user.status !== "ACTIVE" || user.mustChangePassword || !user.storeId) {
    return NextResponse.json({ error: "Acesso à carteira não autorizado." }, { status: 403, headers });
  }
  try {
    const [balance, entries] = await Promise.all([
      authPrisma.storeWalletLedgerEntry.aggregate({
        where: { storeId: user.storeId },
        _sum: { amountCents: true },
      }),
      authPrisma.storeWalletLedgerEntry.findMany({
        where: { storeId: user.storeId },
        orderBy: [{ createdAt: "desc" }],
        take: 100,
        select: {
          id: true, entryType: true, amountCents: true, receiptCode: true, createdAt: true,
          coupon: { select: { publicCode: true, batch: { select: { sequenceNumber: true } } } },
        },
      }),
    ]);
    return NextResponse.json({
      balanceCents: balance._sum.amountCents ?? 0,
      withdrawableCents: balance._sum.amountCents ?? 0,
      withdrawalEnabled: false,
      entries: entries.map((entry) => ({
        id: entry.id,
        type: entry.entryType,
        description: "Entrega de prêmio em mercadoria",
        amountCents: entry.amountCents,
        receiptCode: entry.receiptCode,
        couponCode: entry.coupon.publicCode,
        batchNumber: entry.coupon.batch.sequenceNumber,
        createdAt: entry.createdAt.toISOString(),
      })),
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar a carteira da loja." }, { status: 500, headers });
  }
}
