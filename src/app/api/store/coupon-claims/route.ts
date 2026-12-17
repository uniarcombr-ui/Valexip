import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";
import { startCouponPixPayout } from "@/modules/benefits/start-coupon-pix-payout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
const schema = z.object({ couponId: z.string().min(1).max(128) }).strict();

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
}

async function requireStoreAdmin(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }), user: null, store: null };
  if (user.role !== "STORE_ADMIN" || user.status !== "ACTIVE" || user.mustChangePassword) {
    return { response: NextResponse.json({ error: "Somente o administrador ativo da loja pode solicitar este saque." }, { status: 403, headers }), user: null, store: null };
  }
  const store = await authPrisma.store.findUnique({
    where: { adminUserId: user.id },
    select: { id: true, status: true },
  });
  if (!store || store.status !== "ACTIVE") {
    return { response: NextResponse.json({ error: "Loja não encontrada ou inativa." }, { status: 403, headers }), user: null, store: null };
  }
  return { response: null, user, store };
}

export async function GET(request: NextRequest) {
  const auth = await requireStoreAdmin(request);
  if (auth.response) return auth.response;
  try {
    const [coupons, pixKey] = await Promise.all([
      authPrisma.coupon.findMany({
        where: { storeId: auth.store.id, status: { in: ["STORE_CLAIMABLE", "STORE_REDEEMED"] }, batch: { prizeRuleVersion: { in: [3, 4] } } },
        orderBy: [{ customerRedemptionDeadline: "asc" }, { issuedAt: "asc" }],
        take: 100,
        select: {
          id: true,
          status: true,
          customerRedemptionDeadline: true,
          batch: { select: { sequenceNumber: true, prizePerWinnerCents: true } },
          payout: {
            select: {
              id: true, kind: true, status: true, providerStatus: true, amountCents: true,
              pixKeyMasked: true, requestedAt: true, paidAt: true,
              receipt: { select: { receiptCode: true, version: true, snapshot: true, createdAt: true } },
            },
          },
        },
      }),
      authPrisma.storePixKey.findUnique({
        where: { storeId: auth.store.id },
        select: { keyMasked: true, keyType: true, validatedAt: true },
      }),
    ]);
    return NextResponse.json({
      storePix: {
        validated: Boolean(pixKey?.validatedAt),
        destinationMasked: pixKey?.validatedAt ? pixKey.keyMasked : null,
        keyType: pixKey?.validatedAt ? pixKey.keyType : null,
      },
      coupons: coupons.map((coupon) => ({
        id: coupon.id,
        status: coupon.status,
        amountCents: coupon.batch.prizePerWinnerCents ?? 0,
        deadline: coupon.customerRedemptionDeadline?.toISOString() ?? null,
        batchNumber: coupon.batch.sequenceNumber,
        payout: coupon.payout ? {
          id: coupon.payout.id,
          kind: coupon.payout.kind,
          status: coupon.payout.status,
          providerStatus: coupon.payout.providerStatus,
          amountCents: coupon.payout.amountCents,
          destinationMasked: coupon.payout.pixKeyMasked,
          requestedAt: coupon.payout.requestedAt?.toISOString() ?? null,
          paidAt: coupon.payout.paidAt?.toISOString() ?? null,
          receipt: coupon.payout.receipt ? {
            receiptCode: coupon.payout.receipt.receiptCode,
            version: coupon.payout.receipt.version,
            snapshot: coupon.payout.receipt.snapshot,
            createdAt: coupon.payout.receipt.createdAt.toISOString(),
          } : null,
        } : null,
      })),
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar os prêmios liberados para a loja." }, { status: 500, headers });
  }
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireStoreAdmin(request);
  if (auth.response) return auth.response;

  let raw: unknown;
  try { raw = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Solicitação de prêmio inválida." }, { status: 400, headers });

  try {
    const coupon = await authPrisma.coupon.findFirst({
      where: { id: parsed.data.couponId, storeId: auth.store.id, status: "STORE_CLAIMABLE", batch: { prizeRuleVersion: { in: [3, 4] } } },
      select: { id: true },
    });
    if (!coupon) return NextResponse.json({ error: "Prêmio não liberado para esta loja ou já processado." }, { status: 404, headers });

    const payout = await startCouponPixPayout({
      couponId: coupon.id,
      storeId: auth.store.id,
      actorId: auth.user.id,
      kind: "STORE_EXPIRED_CLAIM",
    });
    return NextResponse.json({
      payout: {
        id: payout.id, status: payout.status, amountCents: payout.amountCents,
        destinationMasked: payout.pixKeyMasked, providerStatus: payout.providerStatus,
        requestedAt: payout.requestedAt?.toISOString() ?? null,
      },
      message: "Saque solicitado. O prêmio só será marcado como resgatado pela loja após a confirmação do Asaas.",
    }, { status: 202, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const prismaCode = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "COUPON_PAYOUT_ACTOR_FORBIDDEN") return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });
    if (code === "COUPON_PAYOUT_NOT_FOUND" || code === "COUPON_STORE_CLAIM_NOT_AVAILABLE") return NextResponse.json({ error: "Prêmio não liberado para esta loja ou já processado." }, { status: 409, headers });
    if (code === "STORE_PIX_KEY_NOT_VALIDATED") return NextResponse.json({ error: "A titularidade da chave Pix da loja ainda não foi validada. O saque permanece bloqueado." }, { status: 409, headers });
    if (code === "COUPON_PAYOUT_PREVIOUS_TRANSFER_NOT_TERMINAL") return NextResponse.json({ error: "O Asaas ainda não confirmou a falha terminal da transferência anterior. Nenhuma nova tentativa foi criada." }, { status: 409, headers });
    if (code === "COUPON_PAYOUT_PREVIOUS_TRANSFER_DESTINATION_UNAVAILABLE" || code === "COUPON_PAYOUT_PREVIOUS_TRANSFER_DESTINATION_MISMATCH") return NextResponse.json({ error: "Não foi possível confirmar que a transferência anterior usou a chave Pix registrada. O novo saque foi bloqueado por segurança; solicite uma conferência administrativa." }, { status: 409, headers });
    if (prismaCode === "P2002" || code === "COUPON_PAYOUT_ALREADY_EXISTS") return NextResponse.json({ error: "Este prêmio já possui uma solicitação de saque ou precisa de conciliação. Atualize a lista antes de tentar novamente." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível iniciar o saque. O estado será preservado para conciliação; atualize a lista antes de repetir." }, { status: 502, headers });
  }
}
