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

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  status: z.enum(["ACTIVE", "PAUSED", "CLOSED", "ARCHIVED"]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Informe ao menos um campo para alterar.");

export async function PATCH(request: NextRequest, context: Context) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { eventId } = await context.params;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Dados de edição inválidos." }, { status: 400, headers });

  try {
    const event = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "EventQueue" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`;
      const previous = await tx.event.findUnique({
        where: { id: eventId },
        include: { operators: { include: { user: { select: { username: true } } } } },
      });
      if (!previous) return null;
      const startsAt = parsed.data.startsAt === undefined ? previous.startsAt : parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;
      const endsAt = parsed.data.endsAt === undefined ? previous.endsAt : parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
      if (startsAt && endsAt && endsAt <= startsAt) throw new Error("EVENT_DATE_RANGE_INVALID");
      if ((previous.status === "CLOSED" || previous.status === "ARCHIVED")
        && parsed.data.status !== undefined && parsed.data.status !== previous.status) {
        throw new Error("EVENT_CANNOT_REOPEN");
      }
      if (parsed.data.status === "ACTIVE" && previous.status !== "ACTIVE") {
        const [activeOperatorCount, activePrizeCount] = await Promise.all([
          tx.eventOperator.count({ where: { eventId, active: true, user: { status: "ACTIVE" } } }),
          tx.eventPrize.count({ where: { eventId, status: "ACTIVE" } }),
        ]);
        if (activeOperatorCount < 1 || activePrizeCount < 1) throw new Error("EVENT_REQUIRES_OPERATOR_AND_PRIZE");
      }
      const updated = await tx.event.update({
        where: { id: eventId },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
          ...(parsed.data.startsAt !== undefined ? { startsAt } : {}),
          ...(parsed.data.endsAt !== undefined ? { endsAt } : {}),
          ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),

        },
        include: { operators: { include: { user: { select: { id: true, username: true, fullName: true, status: true } } } } },
      });
      if (parsed.data.status) {
        const queueStatus = parsed.data.status === "PAUSED" ? "PAUSED"
          : parsed.data.status === "CLOSED" ? "CLOSED"
          : parsed.data.status === "ARCHIVED" ? "ARCHIVED" : "ACTIVE";

        // Only the current operational occurrence may change with the reusable
        // event. Historical queues are immutable, even if legacy data left one
        // of them in PAUSED state.
        const currentOccurrences = await tx.eventOccurrence.findMany({
          where: { eventId, status: { in: ["ACTIVE", "PAUSED"] } },
          orderBy: { createdAt: "desc" },
          take: 2,
          select: { id: true, status: true },
        });
        if (currentOccurrences.length > 1) throw new Error("EVENT_MULTIPLE_CURRENT_OCCURRENCES");
        for (const occurrence of currentOccurrences) {
          await tx.eventOccurrence.update({
            where: { id: occurrence.id },
            data: {
              status: parsed.data.status,
              name: updated.name,
              description: updated.description,
              startsAt: updated.startsAt,
              endsAt: updated.endsAt,
              mode: updated.mode,
              ...(parsed.data.status === "ACTIVE" && occurrence.status === "PAUSED" ? { openedAt: new Date() } : {}),
              ...(parsed.data.status === "CLOSED" || parsed.data.status === "ARCHIVED" ? { closedAt: new Date() } : {}),
            },
          });
          await tx.eventQueue.updateMany({
            where: {
              occurrenceId: occurrence.id,
              ...(parsed.data.status === "ACTIVE" ? { status: "PAUSED" } : { status: { in: ["ACTIVE", "PAUSED"] } }),
            },
            data: { status: queueStatus },
          });
        }
      }

      if (parsed.data.status === undefined && (
        parsed.data.name !== undefined || parsed.data.description !== undefined
        || parsed.data.startsAt !== undefined || parsed.data.endsAt !== undefined
      )) {
        const currentOccurrence = await tx.eventOccurrence.findFirst({
          where: { eventId, status: { in: ["ACTIVE", "PAUSED"] } },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        if (currentOccurrence) {
          await tx.eventOccurrence.update({
            where: { id: currentOccurrence.id },
            data: {
              name: updated.name,
              description: updated.description,
              startsAt: updated.startsAt,
              endsAt: updated.endsAt,
            },
          });
        }
      }
      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_UPDATED",
          entityType: "Event",
          entityId: eventId,
          metadata: {
            before: { name: previous.name, description: previous.description, startsAt: previous.startsAt?.toISOString() ?? null, endsAt: previous.endsAt?.toISOString() ?? null, status: previous.status, operatorCount: previous.operators.length, operatorUserIds: previous.operators.map((operator) => operator.userId) },
            after: parsed.data,
          },
        },
      });
      return updated;
    });
    if (!event) return NextResponse.json({ error: "Evento não encontrado." }, { status: 404, headers });
    return NextResponse.json({ event }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "EVENT_DATE_RANGE_INVALID") return NextResponse.json({ error: "A data final deve ser posterior à data inicial." }, { status: 400, headers });
    if (error instanceof Error && error.message === "EVENT_CANNOT_REOPEN") return NextResponse.json({ error: "Evento encerrado ou arquivado não pode ser reativado. Crie outro evento a partir das configurações." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_MULTIPLE_CURRENT_OCCURRENCES") return NextResponse.json({ error: "Há mais de uma ocasião operacional. Corrija a situação antes de alterar o status do evento." }, { status: 409, headers });
    if (error instanceof Error && error.message === "EVENT_REQUIRES_OPERATOR_AND_PRIZE") return NextResponse.json({ error: "Para ativar o evento, cadastre pelo menos uma maquininha ativa e um prêmio ativo." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível atualizar o evento." }, { status: 500, headers });
  }
}
