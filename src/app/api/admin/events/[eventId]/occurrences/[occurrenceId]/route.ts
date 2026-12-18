import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

type Context = { params: Promise<{ eventId: string; occurrenceId: string }> };
const statusSchema = z.object({
  status: z.enum(["ACTIVE", "PAUSED", "CLOSED", "ARCHIVED"]),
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

export async function PATCH(request: NextRequest, context: Context) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe um estado operacional válido para a ocasião." }, { status: 400, headers });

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
      const requested = parsed.data.status;
      if (current.status === requested) return current;
      if (current.status === "ARCHIVED" || (current.status === "CLOSED" && requested !== "ARCHIVED")) throw new Error("EVENT_OCCURRENCE_TERMINAL");
      if (requested === "PAUSED" && current.status !== "ACTIVE") throw new Error("EVENT_OCCURRENCE_INVALID_TRANSITION");
      if (requested === "ARCHIVED" && current.status !== "CLOSED") throw new Error("EVENT_OCCURRENCE_ARCHIVE_REQUIRES_CLOSED");

      const otherCurrent = await tx.eventOccurrence.count({
        where: { eventId, id: { not: occurrenceId }, status: { in: ["ACTIVE", "PAUSED"] } },
      });
      if (otherCurrent > 0) throw new Error("EVENT_MULTIPLE_CURRENT_OCCURRENCES");

      const queueIds = current.queues.map((queue) => queue.id);
      if (requested === "ACTIVE") {
        if (current.status !== "PAUSED") throw new Error("EVENT_OCCURRENCE_INVALID_TRANSITION");
        const [activeOperators, activePrizeQueues] = await Promise.all([
          tx.eventOperator.count({ where: { eventId, active: true, user: { status: "ACTIVE" } } }),
          tx.eventOccurrencePrize.count({ where: { occurrenceId, status: "ACTIVE", queue: { isNot: null } } }),
        ]);
        if (activeOperators < 1 || activePrizeQueues < 1 || queueIds.length < 1) throw new Error("EVENT_OCCURRENCE_REQUIRES_OPERATOR_AND_PRIZE");
      }

      if (requested === "CLOSED") {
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
      if (queueIds.length > 0) {
        await tx.eventQueue.updateMany({
          where: { id: { in: queueIds }, status: requested === "ARCHIVED" ? "CLOSED" : { in: ["ACTIVE", "PAUSED"] } },
          data: { status: queueStatus },
        });
      }
      const updated = await tx.eventOccurrence.update({
        where: { id: occurrenceId },
        data: {
          status: requested,
          ...(requested === "ACTIVE" && !current.openedAt ? { openedAt: new Date() } : {}),
          ...(requested === "CLOSED" || requested === "ARCHIVED" ? { closedAt: current.closedAt ?? new Date() } : {}),
        },
        include: { prizes: { include: { queue: { include: { groups: { orderBy: { sequence: "desc" }, take: 1 } } } } } },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: user.id,
          action: "EVENT_OCCURRENCE_STATUS_CHANGED",
          entityType: "EventOccurrence",
          entityId: occurrenceId,
          metadata: { eventId, fromStatus: current.status, toStatus: requested, queueIds },
        },
      });
      return updated;
    }, { isolationLevel: "Serializable", maxWait: 15000, timeout: 30000 });

    return NextResponse.json({ occurrence }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_OCCURRENCE_NOT_FOUND") return NextResponse.json({ error: "Ocasião não encontrada neste cadastro." }, { status: 404, headers });
    if (code === "EVENT_OCCURRENCE_TERMINAL" || code === "EVENT_OCCURRENCE_INVALID_TRANSITION" || code === "EVENT_OCCURRENCE_ARCHIVE_REQUIRES_CLOSED") return NextResponse.json({ error: "Transição de estado não permitida. Uma ocasião encerrada não pode ser reaberta." }, { status: 409, headers });
    if (code === "EVENT_MULTIPLE_CURRENT_OCCURRENCES") return NextResponse.json({ error: "Existe outra ocasião operacional ativa ou pausada neste cadastro." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_REQUIRES_OPERATOR_AND_PRIZE") return NextResponse.json({ error: "Para ativar a ocasião, cadastre ao menos uma maquininha ativa e um prêmio ativo com fila configurada." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_PENDING_PAYMENTS") return NextResponse.json({ error: "Existem pagamentos pendentes nesta ocasião. Resolva-os antes de encerrar." }, { status: 409, headers });
    if (code === "EVENT_OCCURRENCE_OPEN_GROUPS") return NextResponse.json({ error: "Existe grupo aberto com participações válidas. Finalize o grupo antes de encerrar a ocasião." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível alterar o estado operacional da ocasião." }, { status: 500, headers });
  }
}
