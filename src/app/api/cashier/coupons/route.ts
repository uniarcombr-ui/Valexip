import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";
import { issueCoupon } from "@/modules/benefits/issue-coupon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

const schema = z.object({
  idempotencyKey: z.string().trim().min(16).max(200),
  purchaseAmountCents: z.number().int().safe().min(1).max(2_147_483_647),
  prizeModality: z.enum(["PIX", "GOODS"]),
}).strict();

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol)
      && parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "CASHIER" || user.mustChangePassword || !user.storeId) {
    return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });
  }
  const store = await authPrisma.store.findUnique({
    where: { id: user.storeId },
    select: { status: true, prizePixEnabled: true, prizeGoodsEnabled: true },
  });
  if (!store || store.status !== "ACTIVE") return NextResponse.json({ error: "A loja está inativa." }, { status: 403, headers });
  return NextResponse.json({
    modalities: [
      ...(store.prizePixEnabled ? ["PIX"] : []),
      ...(store.prizeGoodsEnabled ? ["GOODS"] : []),
    ],
  }, { headers });
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  }

  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "CASHIER" || user.mustChangePassword) {
    return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe uma compra a partir de R$ 1,00 e uma chave de idempotência válida." }, { status: 400, headers });
  }

  try {
    const result = await issueCoupon({
      issuedById: user.id,
      idempotencyKey: parsed.data.idempotencyKey,
      purchaseAmountCents: parsed.data.purchaseAmountCents,
      prizeModality: parsed.data.prizeModality,
    });
    const store = await authPrisma.store.findUnique({
      where: { id: result.coupon.storeId },
      select: { name: true },
    });
    return NextResponse.json({
      coupon: {
        code: result.coupon.publicCode,
        storeName: store?.name ?? "Loja participante",
        purchaseAmountCents: result.coupon.purchaseAmountCents,
        prizeModality: result.coupon.prizeModality,
        prizeAmountCents: result.batch?.prizePerWinnerCents ?? null,
        status: result.coupon.status,
        issuedAt: result.coupon.issuedAt.toISOString(),
        redemptionDeadline: result.coupon.customerRedemptionDeadline?.toISOString() ?? null,
      },
      batch: result.batch ? {
        sequenceNumber: result.batch.sequenceNumber,
        status: result.batch.status,
        completedAt: result.batch.completedAt?.toISOString() ?? null,
      } : null,
      replayed: result.replayed,
    }, { status: result.replayed ? 200 : 201, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "COUPON_ISSUE_INPUT_INVALID") return NextResponse.json({ error: "Informe uma compra de pelo menos R$ 1,00." }, { status: 400, headers });
    if (code === "COUPON_ISSUER_FORBIDDEN") return NextResponse.json({ error: "Acesso operacional não autorizado." }, { status: 403, headers });
    if (code === "COUPON_PRIZE_MODALITY_NOT_ENABLED") return NextResponse.json({ error: "Esta loja não está habilitada para a modalidade de prêmio selecionada." }, { status: 403, headers });
    if (code === "COUPON_STORE_INACTIVE") return NextResponse.json({ error: "A loja está inativa." }, { status: 403, headers });
    if (code === "COUPON_PURCHASE_BELOW_MINIMUM") return NextResponse.json({ error: "O valor mínimo para participar é R$ 1,00." }, { status: 422, headers });
    if (code === "COUPON_STORE_COMMISSION_NOT_CONFIGURED") return NextResponse.json({ error: "A comissão desta loja ainda não foi configurada pelo Administrador Geral." }, { status: 503, headers });
    if (code === "COUPON_SHARED_DRAW_CONFIG_UNAVAILABLE") return NextResponse.json({ error: "A fila compartilhada ainda não foi configurada pelo Administrador Geral. Solicite a definição do tamanho do lote e da quantidade de ganhadores." }, { status: 503, headers });
    if (code === "COUPON_BATCH_PRIZE_POOL_INSUFFICIENT") return NextResponse.json({ error: "As comissões registradas neste lote ainda não formam um prêmio mínimo de R$ 0,01 para cada ganhador e para a banca. A emissão foi preservada sem fechar o lote; solicite revisão do Administrador Geral." }, { status: 409, headers });
    if (code === "COUPON_STORE_BILLING_LIMIT_REACHED") return NextResponse.json({ error: "A loja atingiu o limite de cupons ainda não quitados. Gere e pague a cobrança Pix para liberar novas emissões." }, { status: 409, headers });
    if (code === "COUPON_IDEMPOTENCY_KEY_CONFLICT") return NextResponse.json({ error: "Esta chave de operação já foi usada em outra emissão." }, { status: 409, headers });
    if (code === "COUPON_PLATFORM_FEE_OUT_OF_RANGE") return NextResponse.json({ error: "O valor calculado excede o limite financeiro suportado." }, { status: 422, headers });
    return NextResponse.json({ error: "Não foi possível emitir o cupom. Repita a tentativa com a mesma chave de idempotência." }, { status: 500, headers });
  }
}
