import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma } from "@/lib/auth/session";
import { startCouponPixPayout } from "@/modules/benefits/start-coupon-pix-payout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ publicCode: string }> };

const schema = z.object({
  pixKey: z.string().trim().min(3).max(200),
  pixKeyType: z.enum(["CPF", "CNPJ", "EMAIL", "PHONE", "EVP"]),
}).strict();

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
}

function rateLimitKey(request: NextRequest, publicCode: string) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update("public-coupon-payout:" + publicCode + ":" + ip).digest("hex");
}

async function allowAttempt(keyHash: string) {
  const rows = await authPrisma.$queryRaw<Array<{ attempts: number; blockedUntil: Date | null }>>`
    INSERT INTO "LoginAttemptBucket" ("keyHash", "attempts", "windowStartedAt", "updatedAt")
    VALUES (${keyHash}, 1, NOW(), NOW())
    ON CONFLICT ("keyHash") DO UPDATE SET
      "attempts" = CASE
        WHEN "LoginAttemptBucket"."windowStartedAt" < NOW() - INTERVAL '15 minutes' THEN 1
        ELSE "LoginAttemptBucket"."attempts" + 1
      END,
      "windowStartedAt" = CASE
        WHEN "LoginAttemptBucket"."windowStartedAt" < NOW() - INTERVAL '15 minutes' THEN NOW()
        ELSE "LoginAttemptBucket"."windowStartedAt"
      END,
      "blockedUntil" = CASE
        WHEN "LoginAttemptBucket"."blockedUntil" IS NOT NULL AND "LoginAttemptBucket"."blockedUntil" > NOW()
          THEN "LoginAttemptBucket"."blockedUntil"
        WHEN "LoginAttemptBucket"."windowStartedAt" < NOW() - INTERVAL '15 minutes'
          THEN NULL
        WHEN "LoginAttemptBucket"."attempts" + 1 > 5
          THEN NOW() + INTERVAL '15 minutes'
        ELSE NULL
      END,
      "updatedAt" = NOW()
    RETURNING "attempts", "blockedUntil"
  `;
  const row = rows[0];
  return Boolean(row && row.attempts <= 5 && (!row.blockedUntil || row.blockedUntil <= new Date()));
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const { publicCode } = await context.params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(publicCode)) {
    return NextResponse.json({ error: "Cupom não encontrado." }, { status: 404, headers });
  }

  let raw: unknown;
  try { raw = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Informe uma chave Pix válida e o tipo correspondente." }, { status: 400, headers });

  try {
    if (!await allowAttempt(rateLimitKey(request, publicCode))) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente." }, { status: 429, headers });
    }
    const coupon = await authPrisma.coupon.findUnique({
      where: { publicCode },
      select: { id: true, storeId: true, prizeModality: true },
    });
    if (!coupon) return NextResponse.json({ error: "Cupom não encontrado." }, { status: 404, headers });
    if (coupon.prizeModality !== "PIX") return NextResponse.json({ error: "Este título é de Prêmio Mercadoria. O resgate deve ser realizado presencialmente na loja de origem, mediante entrega do produto." }, { status: 409, headers });

    const payout = await startCouponPixPayout({
      couponId: coupon.id,
      publicCode,
      storeId: coupon.storeId,
      publicCustomerRequest: true,
      kind: "CUSTOMER_REDEMPTION",
      method: "PIX",
      customerPix: parsed.data,
    });
    return NextResponse.json({
      payout: {
        id: payout.id,
        status: payout.status,
        amountCents: payout.amountCents,
        destinationMasked: payout.pixKeyMasked,
        providerStatus: payout.providerStatus,
        requestedAt: payout.requestedAt?.toISOString() ?? null,
      },
      message: "Solicitação recebida. O prêmio será baixado somente após a confirmação da transferência Pix.",
    }, { status: 202, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "COUPON_PAYOUT_NOT_FOUND") return NextResponse.json({ error: "Cupom não encontrado." }, { status: 404, headers });
    if (code === "COUPON_CUSTOMER_REDEMPTION_NOT_AVAILABLE") return NextResponse.json({ error: "O prazo de 30 dias terminou ou este prêmio já foi resgatado." }, { status: 409, headers });
    if (code === "COUPON_CUSTOMER_PRIZE_AMOUNT_UNAVAILABLE") return NextResponse.json({ error: "Não foi possível confirmar o valor deste prêmio para solicitar o Pix." }, { status: 409, headers });
    if (code === "COUPON_CUSTOMER_PIX_KEY_INVALID") return NextResponse.json({ error: "A chave Pix não corresponde ao tipo informado." }, { status: 400, headers });
    if (code === "COUPON_PAYOUT_ALREADY_EXISTS") return NextResponse.json({ error: "Este prêmio já possui uma solicitação de pagamento ativa ou registrada." }, { status: 409, headers });
    if (code === "COUPON_PAYOUT_PREVIOUS_TRANSFER_NOT_TERMINAL") return NextResponse.json({ error: "A transferência anterior ainda está sendo verificada. Não faremos outro envio enquanto o estado não for confirmado." }, { status: 409, headers });
    if (code === "COUPON_PAYOUT_PROVIDER_REJECTED") return NextResponse.json({ error: "O provedor recusou a transferência. O estado foi registrado para conferência." }, { status: 422, headers });
    return NextResponse.json({ error: "Não foi possível solicitar o Pix agora. O estado do prêmio foi preservado para conciliação." }, { status: 502, headers });
  }
}
