import { NextRequest, NextResponse } from "next/server";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ publicCode: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "CASHIER" || user.status !== "ACTIVE" || user.mustChangePassword || !user.storeId) {
    return NextResponse.json({ error: "Acesso operacional não autorizado." }, { status: 403, headers });
  }

  const { publicCode } = await context.params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(publicCode)) {
    return NextResponse.json({ error: "Cupom não encontrado nesta loja." }, { status: 404, headers });
  }

  try {
    const coupon = await authPrisma.coupon.findFirst({
      where: { publicCode, storeId: user.storeId },
      select: {
        id: true,
        publicCode: true,
        purchaseAmountCents: true,
        prizeModality: true,
        status: true,
        issuedAt: true,
        drawnAt: true,
        customerRedemptionDeadline: true,
        redeemedAt: true,
        batch: { select: { sequenceNumber: true, status: true, completedAt: true, storeId: true, prizePerWinnerCents: true } },
        payout: {
          select: {
            kind: true,
            method: true,
            status: true,
            amountCents: true,
            pixKeyMasked: true,
            providerStatus: true,
            providerFailureReason: true,
            providerTransferId: true,
            providerReceiptUrl: true,
            requestedAt: true,
            paidAt: true,
            receipt: { select: { receiptCode: true, version: true, snapshot: true, createdAt: true } },
          },
        },
      },
    });
    if (!coupon) return NextResponse.json({ error: "Cupom não encontrado nesta loja." }, { status: 404, headers });

    const now = new Date();
    const withinCustomerWindow = coupon.status === "WINNER"
      && Boolean(coupon.customerRedemptionDeadline)
      && coupon.customerRedemptionDeadline! > now;
    const storePixKey = withinCustomerWindow
      ? await authPrisma.storePixKey.findUnique({
          where: { storeId: user.storeId },
          select: { keyMasked: true, keyType: true, validatedAt: true },
        })
      : null;

    return NextResponse.json({
      coupon: {
        code: coupon.publicCode,
        purchaseAmountCents: coupon.purchaseAmountCents,
        prizeModality: coupon.prizeModality,
        prizeAmountCents: coupon.batch.prizePerWinnerCents
          ?? (coupon.batch.storeId === null && coupon.batch.status === "DRAWN" ? coupon.purchaseAmountCents : null),
        status: coupon.status,
        issuedAt: coupon.issuedAt.toISOString(),
        drawnAt: coupon.drawnAt?.toISOString() ?? null,
        redemptionDeadline: coupon.customerRedemptionDeadline?.toISOString() ?? null,
        redeemedAt: coupon.redeemedAt?.toISOString() ?? null,
        batchNumber: coupon.batch.sequenceNumber,
        batchStatus: coupon.batch.status,
        batchCompletedAt: coupon.batch.completedAt?.toISOString() ?? null,
      },
      redemption: {
        available: false, // Prize redemption is exclusively requested by the winner on the public mobile page.
        storePix: {
          available: Boolean(storePixKey?.validatedAt),
          destinationMasked: storePixKey?.validatedAt ? storePixKey.keyMasked : null,
          pixKeyType: storePixKey?.validatedAt ? storePixKey.keyType : null,
        },
        customerPix: { available: withinCustomerWindow },
        payout: coupon.payout ? {
          kind: coupon.payout.kind,
          method: coupon.payout.method,
          status: coupon.payout.status,
          amountCents: coupon.payout.amountCents,
          destinationMasked: coupon.payout.pixKeyMasked,
          providerStatus: coupon.payout.providerStatus,
          providerFailureReason: coupon.payout.providerFailureReason,
          transferId: coupon.payout.providerTransferId,
          receiptUrl: coupon.payout.providerReceiptUrl,
          requestedAt: coupon.payout.requestedAt?.toISOString() ?? null,
          paidAt: coupon.payout.paidAt?.toISOString() ?? null,
          receipt: coupon.payout.receipt ? {
            receiptCode: coupon.payout.receipt.receiptCode,
            version: coupon.payout.receipt.version,
            snapshot: coupon.payout.receipt.snapshot,
            createdAt: coupon.payout.receipt.createdAt.toISOString(),
          } : null,
        } : null,
      },
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar o cupom para resgate agora." }, { status: 500, headers });
  }
}
