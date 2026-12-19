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
  if (!parsed.success) return NextResponse.json({ error: "Dados de edição inválidos. O estado operacional deve ser alterado na ocasião." }, { status: 400, headers });

  try {
    const event = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      const previous = await tx.event.findUnique({
        where: { id: eventId },
        include: { operators: { include: { user: { select: { username: true } } } } },
      });
      if (!previous) return null;
      const updated = await tx.event.update({
        where: { id: eventId },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        },
        include: { operators: { include: { user: { select: { id: true, username: true, fullName: true, status: true } } } } },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_TEMPLATE_UPDATED",
          entityType: "Event",
          entityId: eventId,
          metadata: {
            before: { name: previous.name, description: previous.description, operatorCount: previous.operators.length, operatorUserIds: previous.operators.map((operator) => operator.userId) },
            after: parsed.data,
          },
        },
      });
      return updated;
    }, { isolationLevel: "Serializable", maxWait: 15000, timeout: 30000 });
    if (!event) return NextResponse.json({ error: "Evento não encontrado." }, { status: 404, headers });
    return NextResponse.json({ event }, { headers });
  } catch (error) {
    return NextResponse.json({ error: "Não foi possível atualizar o cadastro-base do evento." }, { status: 500, headers });
  }
}
