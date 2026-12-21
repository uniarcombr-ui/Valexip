import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ eventId: string }> };

const schema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  mode: z.enum(["PAID", "FREE"]).optional(),
  prizeIds: z.array(z.string().trim().min(1).max(128)).max(200).optional(),
}).strict().refine((value) => !value.startsAt || !value.endsAt || new Date(value.endsAt) > new Date(value.startsAt), {
  message: "A data final deve ser posterior à data inicial.",
  path: ["endsAt"],
});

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

  const preparationKey = request.headers.get("idempotency-key")?.trim();
  if (!preparationKey || preparationKey.length < 16 || preparationKey.length > 200) return NextResponse.json({ error: "Chave de preparação inválida." }, { status: 400, headers });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Dados da nova ocasião inválidos." }, { status: 400, headers });
  const { eventId } = await context.params;
  const preparationPayloadHash = createHash("sha256")
    .update(JSON.stringify({ ...parsed.data, ...(parsed.data.prizeIds ? { prizeIds: [...parsed.data.prizeIds].sort() } : {}) }))
    .digest("hex");

  try {
    const result = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({ where: { id: eventId }, include: { prizes: { orderBy: { createdAt: "asc" } } } });
      if (!event) throw new Error("EVENT_NOT_FOUND");
      const replay = await tx.eventOccurrence.findUnique({ where: { preparationKey }, include: { prizes: { orderBy: { createdAt: "asc" }, include: { queues: true } } } });
      if (replay) {
        if (replay.eventId !== eventId || !replay.preparationPayloadHash || replay.preparationPayloadHash !== preparationPayloadHash) {
          throw new Error("EVENT_OCCURRENCE_IDEMPOTENCY_CONFLICT");
        }
        return { occurrence: replay, prizes: replay.prizes.map((snapshot) => ({ snapshot, queues: snapshot.queues })), previousOccurrenceId: null, replayed: true };
      }

      const selected = parsed.data.prizeIds
        ? event.prizes.filter((prize) => parsed.data.prizeIds!.includes(prize.id))
        : event.prizes.filter((prize) => prize.status === "ACTIVE");
      if (parsed.data.prizeIds && (
        parsed.data.prizeIds.length !== new Set(parsed.data.prizeIds).size
        || selected.length !== parsed.data.prizeIds.length
        || selected.some((prize) => prize.status !== "ACTIVE")
      )) {
        throw new Error("EVENT_SELECTED_PRIZES_INVALID");
      }
      if (selected.length === 0) throw new Error("EVENT_OCCURRENCE_REQUIRES_PRIZE");

      const mode = parsed.data.mode ?? "FREE";
      if (mode === "FREE" && selected.some((prize) =>
        prize.participationMode !== "FREE_ONLY"
        || prize.paidPriceCents != null
        || prize.fundingSource !== "REGISTERED"
      )) {
        throw new Error("EVENT_FREE_PRIZE_CONFIGURATION_INVALID");
      }

      const current = await tx.eventOccurrence.findMany({
        where: { eventId, status: { in: ["ACTIVE", "PAUSED"] } },
        orderBy: { createdAt: "desc" },
        include: { queues: { select: { id: true } } },
      });
      if (current.length > 1) throw new Error("EVENT_MULTIPLE_CURRENT_OCCURRENCES");
      const previous = current[0] ?? null;
      if (previous) {
        const queueIds = previous.queues.map((queue) => queue.id);
        const pendingPayments = await tx.eventPayment.count({ where: { occurrenceId: previous.id, status: "PENDING" } });
        if (pendingPayments > 0) throw new Error("EVENT_OCCURRENCE_PENDING_PAYMENTS");
        if (queueIds.length) {
          for (const queueId of queueIds) {
            await tx.$queryRaw`SELECT "id" FROM "EventQueue" WHERE "id" = ${queueId} FOR UPDATE`;
          }
          const occupiedOpenGroups = await tx.eventGroup.count({
            where: { queueId: { in: queueIds }, status: "OPEN", OR: [
              { eligibleCount: { gt: 0 } },
              { coupons: { some: { status: "ELIGIBLE" } } },
            ] },
          });
          if (occupiedOpenGroups > 0) throw new Error("EVENT_OCCURRENCE_OPEN_GROUPS");
          await tx.eventGroup.updateMany({
            where: { queueId: { in: queueIds }, status: "OPEN" },
            data: { status: "CLOSED", closedAt: new Date() },
          });
          await tx.eventQueue.updateMany({ where: { id: { in: queueIds } }, data: { status: "CLOSED" } });
        }
        await tx.eventOccurrence.update({
          where: { id: previous.id },
          data: { status: "CLOSED", closedAt: new Date() },
        });
      }

      const startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;
      const endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
      if (startsAt && endsAt && endsAt <= startsAt) throw new Error("EVENT_DATE_RANGE_INVALID");
      const name = parsed.data.name ?? event.name;
      const description = parsed.data.description === undefined ? event.description : parsed.data.description;
      const occurrence = await tx.eventOccurrence.create({
        data: {
          eventId, name, description, startsAt, endsAt, mode, status: "PAUSED", createdById: user.id, preparationKey, preparationPayloadHash,
        },
      });

      const createdPrizes = [];
      for (const prize of selected) {
        const snapshot = await tx.eventOccurrencePrize.create({
          data: {
            occurrenceId: occurrence.id,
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
            occurrenceId: occurrence.id,
            occurrencePrizeId: snapshot.id,
            status: "PAUSED",
            participationMode: snapshot.participationMode,
            queueOrigin,
            paidPriceCents: queueOrigin === "FREE" ? null : snapshot.paidPriceCents,
            targetGroupSize: snapshot.targetGroupSize,
            winnersPerGroup: snapshot.winnersPerGroup,
            ruleVersion: snapshot.ruleVersion,
          },
        })));
        createdPrizes.push({ snapshot, queues });
      }

      await tx.eventAuditEvent.create({
        data: {
          actorId: user.id,
          action: "EVENT_OCCURRENCE_PREPARED",
          entityType: "EventOccurrence",
          entityId: occurrence.id,
          metadata: {
            eventId,
            previousOccurrenceId: previous?.id ?? null,
            occurrenceId: occurrence.id,
            prizeIds: selected.map((prize) => prize.id),
            queueIds: createdPrizes.flatMap((item) => item.queues.map((queue) => queue.id)),
            operatorsPreserved: true,
            financialDebtsPreserved: true,
          },
        },
      });
      return { occurrence, prizes: createdPrizes, previousOccurrenceId: previous?.id ?? null, replayed: false };
    }, { isolationLevel: "Serializable", maxWait: 15000, timeout: 30000 });

    return NextResponse.json({ ...result, message: "Nova ocasião preparada e pausada. Ative a ocasião quando estiver pronto para iniciar." }, { status: result.replayed ? 200 : 201, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_NOT_FOUND") return NextResponse.json({ error: "Evento não encontrado." }, { status: 404, headers });
    if (code === "EVENT_OCCURRENCE_IDEMPOTENCY_CONFLICT") return NextResponse.json({ error: "A chave de preparação já foi usada com outro evento ou com dados diferentes. Gere uma nova chave para uma nova preparação." }, { status: 409, headers });
    if (code === "EVENT_MULTIPLE_CURRENT_OCCURRENCES") return NextResponse.json({ error: "Há mais de uma ocasião operacional. Corrija a situação antes de preparar outra." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_PENDING_PAYMENTS") return NextResponse.json({ error: "Existem pagamentos pendentes na ocasião atual. Resolva-os antes de preparar a próxima." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_OPEN_GROUPS") return NextResponse.json({ error: "Existe grupo aberto com participações válidas. Finalize o grupo antes de preparar a próxima ocasião." }, { status: 409, headers });
    if (code === "EVENT_SELECTED_PRIZES_INVALID") return NextResponse.json({ error: "A seleção contém prêmio inexistente, repetido ou inativo. Ative os prêmios desejados no cadastro antes de preparar a ocasião." }, { status: 400, headers });
    if (code === "EVENT_OCCURRENCE_REQUIRES_PRIZE") return NextResponse.json({ error: "Selecione pelo menos um prêmio ativo para a nova ocasião." }, { status: 400, headers });
    if (code === "EVENT_FREE_PRIZE_CONFIGURATION_INVALID") return NextResponse.json({ error: "Uma ocasião gratuita só pode receber prêmios exclusivamente gratuitos, sem preço de participação e com prêmio previamente cadastrado." }, { status: 400, headers });
    if (code === "EVENT_DATE_RANGE_INVALID") return NextResponse.json({ error: "A data final deve ser posterior à data inicial." }, { status: 400, headers });
    return NextResponse.json({ error: "Não foi possível preparar a nova ocasião." }, { status: 500, headers });
  }
}
