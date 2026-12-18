import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ eventId: string; prizeId: string }> };

async function requireAdmin(request: NextRequest) {
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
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

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  imageUrl: z.string().url().max(2048).nullable().optional(),
  prizeType: z.enum(["MONETARY", "PHYSICAL", "SERVICE", "OTHER"]).optional(),
  fundingSource: z.enum(["REVENUE_POOL", "REGISTERED"]).optional(),
  declaredValueCents: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  redemptionInstructions: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(["ACTIVE", "PAUSED", "CLOSED", "ARCHIVED"]).optional(),
  participationMode: z.enum(["PAID_ONLY", "FREE_ONLY", "PAID_AND_FREE"]).optional(),
  paidPriceCents: z.number().int().min(100).max(2_147_483_647).nullable().optional(),
  targetGroupSize: z.number().int().min(1).max(100000).optional(),
  winnersPerGroup: z.number().int().min(1).max(100000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Informe ao menos um campo para alterar.");

export async function PATCH(request: NextRequest, context: Context) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { eventId, prizeId } = await context.params;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Dados de edição do prêmio inválidos." }, { status: 400, headers });

  try {
    const prize = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "EventQueue" WHERE "eventId" = ${eventId} AND "prizeId" = ${prizeId} FOR UPDATE`;
      const previous = await tx.eventPrize.findFirst({
        where: { id: prizeId, eventId },
        include: { queues: { orderBy: { createdAt: "desc" }, take: 1 }, event: { select: { status: true, mode: true } } },
      });
      const currentQueue = previous?.queues[0];
      if (!previous || !currentQueue) return null;
      if (previous.status === "CLOSED" || previous.status === "ARCHIVED") {
        throw new Error("EVENT_PRIZE_FINALIZED");
      }

      const mode = parsed.data.participationMode ?? previous.participationMode;
      const price = parsed.data.paidPriceCents === undefined ? previous.paidPriceCents : parsed.data.paidPriceCents;
      const groupSize = parsed.data.targetGroupSize ?? previous.targetGroupSize;
      const winners = parsed.data.winnersPerGroup ?? previous.winnersPerGroup;
      if (winners > groupSize) throw new Error("EVENT_PRIZE_WINNERS_INVALID");
      if (mode !== "FREE_ONLY" && price == null) throw new Error("EVENT_PRIZE_PRICE_REQUIRED");
      if (mode === "FREE_ONLY" && price != null) throw new Error("EVENT_PRIZE_FREE_PRICE_INVALID");
      const prizeType = parsed.data.prizeType ?? previous.prizeType;
      const description = parsed.data.description === undefined ? previous.description : parsed.data.description;
      const redemptionInstructions = parsed.data.redemptionInstructions === undefined ? previous.redemptionInstructions : parsed.data.redemptionInstructions;
      const declaredValueCents = parsed.data.declaredValueCents === undefined ? previous.declaredValueCents : parsed.data.declaredValueCents;
      const fundingSource = parsed.data.fundingSource ?? previous.fundingSource;
      if (previous.event.mode === "FREE" && (mode !== "FREE_ONLY" || price != null || fundingSource !== "REGISTERED")) throw new Error("EVENT_FREE_PRIZE_CONFIGURATION_INVALID");
      if (!description?.trim() || !redemptionInstructions?.trim()) throw new Error("EVENT_PRIZE_DETAILS_REQUIRED");
      if (prizeType === "MONETARY" && fundingSource === "REGISTERED" && (declaredValueCents == null || declaredValueCents <= 0)) throw new Error("EVENT_PRIZE_VALUE_REQUIRED");

      const ruleChanged = mode !== previous.participationMode
        || price !== previous.paidPriceCents
        || groupSize !== previous.targetGroupSize
        || winners !== previous.winnersPerGroup;
      const nextVersion = previous.ruleVersion + (ruleChanged ? 1 : 0);
      const updated = await tx.eventPrize.update({
        where: { id: prizeId },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
          ...(parsed.data.imageUrl !== undefined ? { imageUrl: parsed.data.imageUrl } : {}),
          prizeType,
          fundingSource,
          ...(parsed.data.declaredValueCents !== undefined ? { declaredValueCents: parsed.data.declaredValueCents } : {}),
          ...(parsed.data.redemptionInstructions !== undefined ? { redemptionInstructions: parsed.data.redemptionInstructions } : {}),
          ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
          participationMode: mode,
          paidPriceCents: price,
          targetGroupSize: groupSize,
          winnersPerGroup: winners,
          ruleVersion: nextVersion,
        },
      });

      const nextQueueStatus = previous.event.status === "ARCHIVED" ? "ARCHIVED"
        : previous.event.status === "CLOSED" ? "CLOSED"
        : parsed.data.status === "CLOSED" ? "CLOSED"
        : parsed.data.status === "ARCHIVED" ? "ARCHIVED"
        : parsed.data.status === "PAUSED" || previous.event.status === "PAUSED" ? "PAUSED"
        : parsed.data.status === "ACTIVE" ? "ACTIVE" : currentQueue.status;
      await tx.eventQueue.update({
        where: { id: currentQueue.id },
        data: {
          participationMode: mode,
          paidPriceCents: price,
          targetGroupSize: groupSize,
          winnersPerGroup: winners,
          ruleVersion: nextVersion,
          status: nextQueueStatus,
        },
      });

      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_PRIZE_UPDATED",
          entityType: "EventPrize",
          entityId: prizeId,
          metadata: {
            eventId,
            before: {
              name: previous.name, prizeType: previous.prizeType, fundingSource: previous.fundingSource, declaredValueCents: previous.declaredValueCents,
              status: previous.status, participationMode: previous.participationMode, paidPriceCents: previous.paidPriceCents,
              targetGroupSize: previous.targetGroupSize, winnersPerGroup: previous.winnersPerGroup, ruleVersion: previous.ruleVersion,
            },
            after: { ...parsed.data, participationMode: mode, paidPriceCents: price, targetGroupSize: groupSize, winnersPerGroup: winners, ruleVersion: nextVersion },
            appliesTo: "NEXT_GROUP_ONLY",
            openGroupSnapshotPreserved: true,
          },
        },
      });
      return tx.eventPrize.findUnique({ where: { id: prizeId }, include: { queues: { orderBy: { createdAt: "desc" }, take: 1 } } });
    });
    if (!prize) return NextResponse.json({ error: "Prêmio não encontrado." }, { status: 404, headers });
    return NextResponse.json({ prize }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "EVENT_PRIZE_FINALIZED") return NextResponse.json({ error: "Prêmio encerrado ou arquivado não pode ser reativado ou alterado." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_PRIZE_WINNERS_INVALID") return NextResponse.json({ error: "A quantidade de ganhadores não pode superar o tamanho do grupo." }, { status: 400, headers });
    if (error instanceof Error && error.message === "EVENT_PRIZE_PRICE_REQUIRED") return NextResponse.json({ error: "Informe o valor para modalidade paga." }, { status: 400, headers });
    if (error instanceof Error && error.message === "EVENT_PRIZE_FREE_PRICE_INVALID") return NextResponse.json({ error: "Prêmio exclusivamente gratuito não deve ter preço de participação." }, { status: 400, headers });
    if (error instanceof Error && error.message === "EVENT_FREE_PRIZE_CONFIGURATION_INVALID") return NextResponse.json({ error: "Evento gratuito exige prêmio cadastrado, participação gratuita e nenhum meio de pagamento." }, { status: 400, headers });
    if (error instanceof Error && error.message === "EVENT_PRIZE_DETAILS_REQUIRED") return NextResponse.json({ error: "Descreva o prêmio e informe como será entregue ou resgatado." }, { status: 400, headers });
    if (error instanceof Error && error.message === "EVENT_PRIZE_VALUE_REQUIRED") return NextResponse.json({ error: "Informe o valor do prêmio em dinheiro." }, { status: 400, headers });
    return NextResponse.json({ error: "Não foi possível atualizar o prêmio." }, { status: 500, headers });
  }
}
