import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

type Context = { params: Promise<{ eventId: string; occurrenceId: string }> };
const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  mode: z.enum(["PAID", "FREE"]).optional(),
  status: z.enum(["ACTIVE", "PAUSED", "CLOSED", "ARCHIVED"]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Informe ao menos um campo para alterar.");

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
}

export async function PATCH(request: NextRequest, context: Context) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe dados válidos para a ocasião." }, { status: 400, headers });

  const { eventId, occurrenceId } = await context.params;
  try {
    const occurrence = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "EventOccurrence" WHERE "id" = ${occurrenceId} AND "eventId" = ${eventId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "EventQueue" WHERE "occurrenceId" = ${occurrenceId} ORDER BY "id" FOR UPDATE`;

      const current = await tx.eventOccurrence.findFirst({
        where: { id: occurrenceId, eventId },
        include: { queues: { select: { id: true } } },
      });
      if (!current) throw new Error("EVENT_OCCURRENCE_NOT_FOUND");
      const requested = parsed.data.status ?? current.status;
      const changesConfiguration = parsed.data.name !== undefined || parsed.data.description !== undefined
        || parsed.data.startsAt !== undefined || parsed.data.endsAt !== undefined || parsed.data.mode !== undefined;
      const statusChanged = parsed.data.status !== undefined && requested !== current.status;
      if (!statusChanged && !changesConfiguration) return current;
      if (current.status === "ARCHIVED" || (current.status === "CLOSED" && (requested !== "ARCHIVED" || changesConfiguration))) throw new Error("EVENT_OCCURRENCE_TERMINAL");
      if (statusChanged && requested === "PAUSED" && current.status !== "ACTIVE") throw new Error("EVENT_OCCURRENCE_INVALID_TRANSITION");
      if (statusChanged && requested === "ARCHIVED" && current.status !== "CLOSED") throw new Error("EVENT_OCCURRENCE_ARCHIVE_REQUIRES_CLOSED");
      if (changesConfiguration && current.status !== "PAUSED") throw new Error("EVENT_OCCURRENCE_CONFIGURATION_LOCKED");
      const startsAt = parsed.data.startsAt === undefined ? current.startsAt : parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;
      const endsAt = parsed.data.endsAt === undefined ? current.endsAt : parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
      if (startsAt && endsAt && endsAt <= startsAt) throw new Error("EVENT_DATE_RANGE_INVALID");
      if (parsed.data.mode !== undefined && parsed.data.mode !== current.mode) {
        const [prizeCount, couponCount, paymentCount] = await Promise.all([
          tx.eventOccurrencePrize.count({ where: { occurrenceId } }),
          tx.eventCoupon.count({ where: { occurrenceId } }),
          tx.eventPayment.count({ where: { occurrenceId } }),
        ]);
        if (prizeCount > 0 || couponCount > 0 || paymentCount > 0) throw new Error("EVENT_OCCURRENCE_MODE_LOCKED");
      }

      const otherCurrent = await tx.eventOccurrence.count({
        where: { eventId, id: { not: occurrenceId }, status: { in: ["ACTIVE", "PAUSED"] } },
      });
      if (otherCurrent > 0) throw new Error("EVENT_MULTIPLE_CURRENT_OCCURRENCES");

      const queueIds = current.queues.map((queue) => queue.id);
      if (statusChanged && requested === "ACTIVE") {
        if (current.status !== "PAUSED") throw new Error("EVENT_OCCURRENCE_INVALID_TRANSITION");
        const [activeOperators, activePrizeQueues] = await Promise.all([
          tx.eventOperator.count({ where: { eventId, active: true, user: { status: "ACTIVE" } } }),
          tx.eventOccurrencePrize.count({ where: { occurrenceId, status: "ACTIVE", queue: { isNot: null } } }),
        ]);
        if (activeOperators < 1 || activePrizeQueues < 1 || queueIds.length < 1) throw new Error("EVENT_OCCURRENCE_REQUIRES_OPERATOR_AND_PRIZE");
      }

      if (statusChanged && requested === "CLOSED") {
        const pendingPayments = await tx.eventPayment.count({ where: { occurrenceId, status: "PENDING" } });
        if (pendingPayments > 0) throw new Error("EVENT_OCCURRENCE_PENDING_PAYMENTS");
        if (queueIds.length > 0) {
          const eligibleOpenGroups = await tx.eventGroup.count({
            where: {
              queueId: { in: queueIds },
              status: "OPEN",
              OR: [{ eligibleCount: { gt: 0 } }, { coupons: { some: { status: "ELIGIBLE" } } }],
            },
          });
          if (eligibleOpenGroups > 0) throw new Error("EVENT_OCCURRENCE_OPEN_GROUPS");
          await tx.eventGroup.updateMany({
            where: { queueId: { in: queueIds }, status: "OPEN" },
            data: { status: "CLOSED", closedAt: new Date() },
          });
        }
      }

      const queueStatus = requested === "ACTIVE" ? "ACTIVE"
        : requested === "PAUSED" ? "PAUSED"
        : requested === "CLOSED" ? "CLOSED" : "ARCHIVED";
      if (statusChanged && queueIds.length > 0) {
        await tx.eventQueue.updateMany({
          where: { id: { in: queueIds }, status: requested === "ARCHIVED" ? "CLOSED" : { in: ["ACTIVE", "PAUSED"] } },
          data: { status: queueStatus },
        });
      }
      const updated = await tx.eventOccurrence.update({
        where: { id: occurrenceId },
        data: {
          status: requested,
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
          ...(parsed.data.startsAt !== undefined ? { startsAt } : {}),
          ...(parsed.data.endsAt !== undefined ? { endsAt } : {}),
          ...(parsed.data.mode !== undefined ? { mode: parsed.data.mode } : {}),
          ...(requested === "ACTIVE" && !current.openedAt ? { openedAt: new Date() } : {}),
          ...(requested === "CLOSED" || requested === "ARCHIVED" ? { closedAt: current.closedAt ?? new Date() } : {}),
        },
        include: { prizes: { include: { queue: { include: { groups: { orderBy: { sequence: "desc" }, take: 1 } } } } } },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: user.id,
          action: statusChanged ? "EVENT_OCCURRENCE_STATUS_CHANGED" : "EVENT_OCCURRENCE_CONFIGURATION_UPDATED",
          entityType: "EventOccurrence",
          entityId: occurrenceId,
          metadata: { eventId, fromStatus: current.status, toStatus: requested, changedFields: Object.keys(parsed.data), queueIds },
        },
      });
      return updated;
    }, { isolationLevel: "Serializable", maxWait: 15000, timeout: 30000 });

    return NextResponse.json({ occurrence }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_OCCURRENCE_NOT_FOUND") return NextResponse.json({ error: "Ocasião não encontrada neste cadastro." }, { status: 404, headers });
    if (code === "EVENT_OCCURRENCE_TERMINAL" || code === "EVENT_OCCURRENCE_INVALID_TRANSITION" || code === "EVENT_OCCURRENCE_ARCHIVE_REQUIRES_CLOSED") return NextResponse.json({ error: "Transição de estado não permitida. Uma ocasião encerrada não pode ser reaberta nem reconfigurada." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_CONFIGURATION_LOCKED") return NextResponse.json({ error: "A configuração só pode ser alterada enquanto a ocasião estiver pausada." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_MODE_LOCKED") return NextResponse.json({ error: "A modalidade não pode ser alterada depois que prêmios, cupons ou pagamentos forem vinculados à ocasião." }, { status: 409, headers });
    if (code === "EVENT_DATE_RANGE_INVALID") return NextResponse.json({ error: "A data final deve ser posterior à data inicial." }, { status: 400, headers });
    if (code === "EVENT_MULTIPLE_CURRENT_OCCURRENCES") return NextResponse.json({ error: "Existe outra ocasião operacional ativa ou pausada neste cadastro." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_REQUIRES_OPERATOR_AND_PRIZE") return NextResponse.json({ error: "Para ativar a ocasião, cadastre ao menos uma maquininha ativa e um prêmio ativo com fila configurada." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_PENDING_PAYMENTS") return NextResponse.json({ error: "Existem pagamentos pendentes nesta ocasião. Resolva-os antes de encerrar." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_OPEN_GROUPS") return NextResponse.json({ error: "Existe grupo aberto com participações válidas. Finalize o grupo antes de encerrar a ocasião." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível alterar o estado operacional da ocasião." }, { status: 500, headers });
  }
}
