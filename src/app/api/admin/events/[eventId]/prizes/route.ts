import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

type Context = { params: Promise<{ eventId: string }> };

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

const prizeSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000).nullable().optional(),
  imageUrl: z.string().url().max(2048).nullable().optional(),
  prizeType: z.enum(["MONETARY", "PHYSICAL", "SERVICE", "OTHER"]),
  fundingSource: z.enum(["REVENUE_POOL", "REGISTERED"]).default("REGISTERED"),
  declaredValueCents: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  redemptionInstructions: z.string().trim().max(4000).nullable().optional(),
  participationMode: z.enum(["PAID_ONLY", "FREE_ONLY", "PAID_AND_FREE"]),
  paidPriceCents: z.number().int().min(100).max(2_147_483_647).nullable().optional(),
  targetGroupSize: z.number().int().min(1).max(100000),
  winnersPerGroup: z.number().int().min(1).max(100000),
}).strict().superRefine((value, ctx) => {
  if (value.winnersPerGroup > value.targetGroupSize) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A quantidade de ganhadores não pode superar o tamanho do grupo.", path: ["winnersPerGroup"] });
  }
  if (value.participationMode !== "FREE_ONLY" && value.paidPriceCents == null) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe o valor da participação paga.", path: ["paidPriceCents"] });
  }
  if (value.participationMode === "FREE_ONLY" && value.paidPriceCents != null) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Prêmio exclusivamente gratuito não deve ter preço de participação.", path: ["paidPriceCents"] });
  }
  if (value.prizeType === "MONETARY" && value.fundingSource === "REGISTERED" && (value.declaredValueCents == null || value.declaredValueCents <= 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe o valor do prêmio em dinheiro.", path: ["declaredValueCents"] });
  }
  if (!value.description?.trim() || !value.redemptionInstructions?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Descreva o prêmio e informe como será entregue ou resgatado.", path: ["description"] });
  }
});

export async function GET(request: NextRequest, context: Context) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { eventId } = await context.params;
  const event = await eventsPrisma.event.findUnique({
    where: { id: eventId },
    include: {
      prizes: {
        orderBy: { createdAt: "asc" },
        include: {
          queues: { orderBy: { createdAt: "desc" }, include: { groups: { orderBy: { sequence: "desc" }, take: 10 } } },
          occurrenceCopies: {
            orderBy: { createdAt: "desc" },
            include: { queue: { include: { groups: { orderBy: { sequence: "desc" }, take: 10 } } } },
          },
        },
      },
      occurrences: {
        orderBy: { createdAt: "desc" },
        include: {
          prizes: {
            orderBy: { createdAt: "asc" },
            include: { queue: { include: { groups: { orderBy: { sequence: "desc" }, take: 10 } } } },
          },
        },
      },
    },
  });
  if (!event) return NextResponse.json({ error: "Evento não encontrado." }, { status: 404, headers });
  return NextResponse.json({ prizes: event.prizes }, { headers });
}

export async function POST(request: NextRequest, context: Context) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { eventId } = await context.params;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = prizeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Revise os dados do prêmio, o valor, o tamanho do grupo e a quantidade de ganhadores." }, { status: 400, headers });

  try {
    const prize = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({ where: { id: eventId }, select: { id: true, status: true, mode: true } });
      if (!event) throw new Error("EVENT_NOT_FOUND");
      if (event.status === "CLOSED" || event.status === "ARCHIVED") throw new Error("EVENT_CLOSED");
      if (event.mode === "FREE" && (parsed.data.participationMode !== "FREE_ONLY" || parsed.data.paidPriceCents != null || parsed.data.fundingSource !== "REGISTERED")) {
        throw new Error("EVENT_FREE_PRIZE_CONFIGURATION_INVALID");
      }
      const currentOccurrences = await tx.eventOccurrence.findMany({
        where: { eventId, status: { in: ["PAUSED", "ACTIVE"] } },
        orderBy: { createdAt: "desc" },
        take: 2,
        select: { id: true, status: true },
      });
      if (currentOccurrences.length > 1) throw new Error("EVENT_MULTIPLE_CURRENT_OCCURRENCES");
      const occurrence = currentOccurrences[0] ?? null;
      if (!occurrence) throw new Error("EVENT_OCCURRENCE_NOT_FOUND");

      const created = await tx.eventPrize.create({
        data: {
          eventId,
          name: parsed.data.name,
          description: parsed.data.description ?? null,
          imageUrl: parsed.data.imageUrl ?? null,
          prizeType: parsed.data.prizeType,
          fundingSource: parsed.data.fundingSource,
          declaredValueCents: parsed.data.declaredValueCents ?? null,
          redemptionInstructions: parsed.data.redemptionInstructions ?? null,
          participationMode: parsed.data.participationMode,
          paidPriceCents: parsed.data.paidPriceCents ?? null,
          targetGroupSize: parsed.data.targetGroupSize,
          winnersPerGroup: parsed.data.winnersPerGroup,
          queues: {
            create: {
              status: event.status === "PAUSED" ? "PAUSED" : "ACTIVE",
              participationMode: parsed.data.participationMode,
              paidPriceCents: parsed.data.paidPriceCents ?? null,
              targetGroupSize: parsed.data.targetGroupSize,
              winnersPerGroup: parsed.data.winnersPerGroup,
            },
          },
        },
        include: { queues: true },
      });
      const occurrencePrize = await tx.eventOccurrencePrize.create({
        data: {
          occurrenceId: occurrence.id,
          sourcePrizeId: created.id,
          name: created.name,
          description: created.description,
          imageUrl: created.imageUrl,
          prizeType: created.prizeType,
          fundingSource: created.fundingSource,
          declaredValueCents: created.declaredValueCents,
          redemptionInstructions: created.redemptionInstructions,
          status: created.status,
          participationMode: created.participationMode,
          paidPriceCents: created.paidPriceCents,
          targetGroupSize: created.targetGroupSize,
          winnersPerGroup: created.winnersPerGroup,
          ruleVersion: created.ruleVersion,
        },
      });
      const linkedQueue = await tx.eventQueue.update({
        where: { id: created.queues[0]!.id },
        data: {
          occurrenceId: occurrence.id,
          occurrencePrizeId: occurrencePrize.id,
          status: occurrence.status === "PAUSED" ? "PAUSED" : "ACTIVE",
        },
        include: { groups: true },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_PRIZE_CREATED",
          entityType: "EventPrize",
          entityId: created.id,
          metadata: {
            eventId,
            participationMode: created.participationMode,
            paidPriceCents: created.paidPriceCents,
            targetGroupSize: created.targetGroupSize,
            winnersPerGroup: created.winnersPerGroup,
            ruleVersion: created.ruleVersion,
          },
        },
      });
      return { ...created, queues: [linkedQueue], occurrencePrize };
    });
    return NextResponse.json({ prize }, { status: 201, headers });
  } catch (error) {
    if (error instanceof Error && error.message === "EVENT_NOT_FOUND") return NextResponse.json({ error: "Evento não encontrado." }, { status: 404, headers });
    if (error instanceof Error && error.message === "EVENT_OCCURRENCE_NOT_FOUND") return NextResponse.json({ error: "Prepare uma ocasião antes de cadastrar prêmios." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_MULTIPLE_CURRENT_OCCURRENCES") return NextResponse.json({ error: "Há mais de uma ocasião operacional. Corrija a situação antes de cadastrar o prêmio." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_CLOSED") return NextResponse.json({ error: "Não é possível adicionar prêmios a um evento encerrado ou arquivado." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_FREE_PRIZE_CONFIGURATION_INVALID") return NextResponse.json({ error: "Evento gratuito exige participação gratuita, prêmio previamente cadastrado e nenhuma cobrança." }, { status: 400, headers });
    return NextResponse.json({ error: "Não foi possível cadastrar o prêmio e sua fila." }, { status: 500, headers });
  }
}
