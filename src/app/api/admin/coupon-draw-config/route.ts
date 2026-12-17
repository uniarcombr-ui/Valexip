import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";
import { reconcileGlobalCouponQueueCounter, updateGlobalCouponDrawConfig } from "@/modules/benefits/issue-coupon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
const CONFIG_ID = "global";
const schema = z.object({
  batchSize: z.number().int().min(1).max(100000),
  winnersPerBatch: z.number().int().min(1).max(100000),
}).strict().refine((value) => value.winnersPerBatch <= value.batchSize, "A quantidade de ganhadores não pode superar o tamanho do lote.");

async function requireAdmin(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  if (user.role !== "ADMIN" || user.mustChangePassword) return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  return { user };
}

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const config = await authPrisma.couponDrawConfig.findUnique({ where: { id: CONFIG_ID } });
  return NextResponse.json({ config }, { headers });
}

export async function PUT(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe tamanho de lote e quantidade de ganhadores válidos." }, { status: 400, headers });

  try {
    const config = await updateGlobalCouponDrawConfig({
      batchSize: parsed.data.batchSize,
      winnersPerBatch: parsed.data.winnersPerBatch,
      actorId: auth.user.id,
    });
    return NextResponse.json({ config }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "COUPON_QUEUE_COUNTER_DIVERGENCE") {
      return NextResponse.json({
        error: "A fila global foi bloqueada por divergência entre o contador e os cupons registrados. É necessária uma reconciliação segura.",
        code: "COUPON_QUEUE_COUNTER_DIVERGENCE",
      }, { status: 409, headers });
    }
    if (error instanceof Error && error.message === "COUPON_SHARED_DRAW_CONFIG_INVALID") {
      return NextResponse.json({ error: "A configuração informada é inválida." }, { status: 400, headers });
    }
    return NextResponse.json({ error: "Não foi possível salvar a configuração dos lotes compartilhados." }, { status: 500, headers });
  }
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const actionSchema = z.object({ action: z.literal("reconcile-counter") }).strict();
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Ação de reconciliação inválida." }, { status: 400, headers });
  try {
    const result = await reconcileGlobalCouponQueueCounter(auth.user.id);
    return NextResponse.json({ result }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "COUPON_QUEUE_RECONCILIATION_REQUIRES_DRAW") {
      return NextResponse.json({
        error: "O lote já atingiu a capacidade. A reconciliação não pode substituir o sorteio.",
        code: error.message,
      }, { status: 409, headers });
    }
    if (error instanceof Error && error.message === "COUPON_QUEUE_STATE_UNAVAILABLE") {
      return NextResponse.json({ error: "A fila global não está em estado válido para reconciliação." }, { status: 409, headers });
    }
    return NextResponse.json({ error: "Não foi possível reconciliar a fila global." }, { status: 500, headers });
  }
}
