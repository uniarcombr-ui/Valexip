import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";
import { closeEventQueueGroupManually } from "@/modules/events/event-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ eventId: string; prizeId: string }> };
const schema = z.object({ occurrenceId: z.string().trim().min(1).max(128), queueOrigin: z.enum(["FREE", "PAID"]) }).strict();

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
  if (user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Identificador da ocasião ou modalidade da fila inválidos." }, { status: 400, headers });
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 200) {
    return NextResponse.json({ error: "Chave de idempotência inválida." }, { status: 400, headers });
  }
  const { eventId, prizeId } = await context.params;
  try {
    const outcome = await closeEventQueueGroupManually({ eventId, occurrenceId: parsed.data.occurrenceId, occurrencePrizeId: prizeId, queueOrigin: parsed.data.queueOrigin, actorId: user.id, idempotencyKey });
    return NextResponse.json({
      group: { id: outcome.result.groupId, status: "DRAWN", eligibleCount: outcome.eligibleCount },
      winners: outcome.winners.map((winner) => ({ code: winner.publicCode })),
      trigger: "MANUAL",
      replayed: outcome.replayed,
    }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_DRAW_IDEMPOTENCY_CONFLICT") return NextResponse.json({ error: "A chave de idempotência já foi usada em outro sorteio ou por outro administrador." }, { status: 409, headers });
    if (code === "EVENT_DRAW_IDEMPOTENCY_KEY_INVALID") return NextResponse.json({ error: "Chave de idempotência inválida." }, { status: 400, headers });
    if (code === "EVENT_QUEUE_NOT_FOUND") return NextResponse.json({ error: "Prêmio ou fila não encontrados." }, { status: 404, headers });
    if (code === "EVENT_GROUP_NOT_OPEN") return NextResponse.json({ error: "Não existe grupo aberto para este sorteio." }, { status: 409, headers });
    if (code === "EVENT_GROUP_HAS_NO_ELIGIBLE_COUPONS") return NextResponse.json({ error: "Não é possível sortear um grupo sem participações válidas." }, { status: 409, headers });
    if (code === "EVENT_GROUP_NOT_ENOUGH_WINNERS") return NextResponse.json({ error: "O grupo ainda não possui participações suficientes para a quantidade de ganhadores configurada." }, { status: 409, headers });
    if (code === "EVENT_GROUP_COUNTER_DIVERGENCE") return NextResponse.json({ error: "A contagem do grupo divergiu do banco de dados. O sorteio foi bloqueado para conferência." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível finalizar o grupo." }, { status: 500, headers });
  }
}
