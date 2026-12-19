import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";
import { issueFreeEventCoupon } from "@/modules/events/event-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ eventId: string; prizeId: string }> };
const schema = z.object({ occurrenceId: z.string().trim().min(1).max(128), idempotencyKey: z.string().trim().min(16).max(200) }).strict();

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
}

export async function POST(request: NextRequest, context: Context) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "OPERATOR" || user.status !== "ACTIVE" || user.mustChangePassword) {
    return NextResponse.json({ error: "Acesso operacional não autorizado." }, { status: 403, headers });
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Chave de operação inválida." }, { status: 400, headers });
  const { eventId, prizeId } = await context.params;

  try {
    const result = await issueFreeEventCoupon({
      eventId,
      occurrenceId: parsed.data.occurrenceId,
      occurrencePrizeId: prizeId,
      issuedByUserId: user.id,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return NextResponse.json({
      coupon: { code: result.coupon.publicCode, origin: result.coupon.origin, status: result.coupon.status, createdAt: result.coupon.createdAt.toISOString() },
      group: { id: result.group.id, sequence: result.group.sequence, status: result.group.status, eligibleCount: result.group.eligibleCount, targetGroupSize: result.group.targetGroupSize },
      draw: result.draw ? {
        eligibleCount: result.draw.eligibleCount,
        winners: result.draw.winners.map((winner) => ({ code: winner.publicCode })),
      } : null,
      replayed: result.replayed,
    }, { status: result.replayed ? 200 : 201, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_OPERATOR_FORBIDDEN") return NextResponse.json({ error: "Este usuário não está autorizado para operar o evento." }, { status: 403, headers });
    if (code === "EVENT_QUEUE_NOT_FOUND") return NextResponse.json({ error: "Prêmio ou fila não encontrados." }, { status: 404, headers });
    if (code === "EVENT_QUEUE_INACTIVE" || code === "EVENT_OUTSIDE_SCHEDULE") return NextResponse.json({ error: "Este evento ou sorteio não está disponível para novas participações." }, { status: 409, headers });
    if (code === "EVENT_FREE_PARTICIPATION_NOT_ALLOWED") return NextResponse.json({ error: "Este sorteio não permite participação gratuita." }, { status: 409, headers });
    if (code === "EVENT_FREE_MODE_CONFIGURATION_INVALID") return NextResponse.json({ error: "A configuração deste evento gratuito está inconsistente. A emissão foi bloqueada para conferência do administrador." }, { status: 409, headers });
    if (code === "EVENT_FREE_MODE_NO_PAYMENT") return NextResponse.json({ error: "Eventos gratuitos não aceitam pagamentos." }, { status: 409, headers });
    if (code === "EVENT_GROUP_COUNTER_DIVERGENCE") return NextResponse.json({ error: "A contagem do grupo divergiu do banco de dados. A emissão foi bloqueada para conferência." }, { status: 409, headers });
    if (code === "EVENT_GROUP_REQUIRES_DRAW") return NextResponse.json({ error: "O grupo atingiu sua meta e precisa ser apurado." }, { status: 409, headers });
    if (code === "EVENT_COUPON_IDEMPOTENCY_CONFLICT") return NextResponse.json({ error: "A chave desta operação já foi usada em outra participação." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível emitir a participação gratuita." }, { status: 500, headers });
  }
}
