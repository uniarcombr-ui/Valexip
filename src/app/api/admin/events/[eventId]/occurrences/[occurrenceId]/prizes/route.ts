import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ eventId: string; occurrenceId: string }> };

const bodySchema = z.object({ prizeId: z.string().trim().min(1).max(128) }).strict();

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
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Selecione um modelo de prêmio válido." }, { status: 400, headers });
  const { eventId, occurrenceId } = await context.params;

  try {
    const result = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      const occurrence = await tx.eventOccurrence.findFirst({
        where: { id: occurrenceId, eventId, status: { in: ["PAUSED", "ACTIVE"] } },
        select: { id: true, eventId: true, status: true, mode: true },
      });
      if (!occurrence) throw new Error("EVENT_OCCURRENCE_NOT_AVAILABLE");
      const prize = await tx.eventPrize.findFirst({ where: { id: parsed.data.prizeId, eventId } });
      if (!prize) throw new Error("EVENT_PRIZE_TEMPLATE_NOT_FOUND");
      if (occurrence.mode === "FREE" && (prize.participationMode !== "FREE_ONLY" || prize.paidPriceCents != null || prize.fundingSource !== "REGISTERED")) {
        throw new Error("EVENT_FREE_PRIZE_CONFIGURATION_INVALID");
      }
      const existing = await tx.eventOccurrencePrize.findFirst({
        where: { occurrenceId, sourcePrizeId: prize.id },
        select: { id: true },
      });
      if (existing) throw new Error("EVENT_PRIZE_ALREADY_ATTACHED");

      const snapshot = await tx.eventOccurrencePrize.create({
        data: {
          occurrenceId,
          sourcePrizeId: prize.id,
          name: prize.name,
          description: prize.description,
          imageUrl: prize.imageUrl,
          prizeType: prize.prizeType,
          fundingSource: prize.fundingSource,
          declaredValueCents: prize.declaredValueCents,
          redemptionInstructions: prize.redemptionInstructions,
          status: prize.status,
          participationMode: prize.participationMode,
          paidPriceCents: prize.paidPriceCents,
          targetGroupSize: prize.targetGroupSize,
          winnersPerGroup: prize.winnersPerGroup,
          ruleVersion: prize.ruleVersion,
        },
      });
      const origins = snapshot.participationMode === "PAID_AND_FREE"
        ? (["FREE", "PAID"] as const)
        : snapshot.participationMode === "FREE_ONLY" ? (["FREE"] as const) : (["PAID"] as const);
      const queues = await Promise.all(origins.map((queueOrigin) => tx.eventQueue.create({
        data: {
          eventId,
          prizeId: prize.id,
          occurrenceId,
          occurrencePrizeId: snapshot.id,
          status: occurrence.status === "PAUSED" ? "PAUSED" : "ACTIVE",
          participationMode: snapshot.participationMode,
          queueOrigin,
          paidPriceCents: queueOrigin === "FREE" ? null : snapshot.paidPriceCents,
          targetGroupSize: snapshot.targetGroupSize,
          winnersPerGroup: snapshot.winnersPerGroup,
          ruleVersion: snapshot.ruleVersion,
        },
      })));
      await tx.eventAuditEvent.create({
        data: {
          actorId: user.id,
          action: "EVENT_OCCURRENCE_PRIZE_ATTACHED",
          entityType: "EventOccurrencePrize",
          entityId: snapshot.id,
          metadata: { eventId, occurrenceId, sourcePrizeId: prize.id, queueIds: queues.map((queue) => queue.id), queueOrigins: origins },
        },
      });
      return { snapshot, queues };
    });
    return NextResponse.json(result, { status: 201, headers });
  } catch (error) {
    if (error instanceof Error && error.message === "EVENT_OCCURRENCE_NOT_AVAILABLE") return NextResponse.json({ error: "A ocasião não existe ou não aceita alterações de prêmios." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_PRIZE_TEMPLATE_NOT_FOUND") return NextResponse.json({ error: "Modelo de prêmio não encontrado neste cadastro." }, { status: 404, headers });
    if (error instanceof Error && error.message === "EVENT_PRIZE_ALREADY_ATTACHED") return NextResponse.json({ error: "Este modelo já foi incluído nesta ocasião." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_FREE_PRIZE_CONFIGURATION_INVALID") return NextResponse.json({ error: "A configuração do prêmio é incompatível com uma ocasião gratuita." }, { status: 400, headers });
    return NextResponse.json({ error: "Não foi possível incluir o prêmio na ocasião." }, { status: 500, headers });
  }
}
