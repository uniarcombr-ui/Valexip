import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashEventPassword } from "@/lib/events/password";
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

const createSchema = z.object({
  fullName: z.string().trim().min(3).max(120),
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_.-]+$/),
  password: z.string().min(6).max(1024),
}).strict();

export async function GET(request: NextRequest, context: Context) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { eventId } = await context.params;
  const event = await eventsPrisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, operators: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, username: true, fullName: true, status: true } } } } },
  });
  if (!event) return NextResponse.json({ error: "Evento não encontrado." }, { status: 404, headers });
  return NextResponse.json({ operators: event.operators }, { headers });
}

export async function POST(request: NextRequest, context: Context) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { eventId } = await context.params;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe nome, login e senha válidos para a maquininha." }, { status: 400, headers });

  try {
    const passwordHash = await hashEventPassword(parsed.data.password);
    const operator = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({ where: { id: eventId }, select: { id: true, status: true } });
      if (!event) throw new Error("EVENT_NOT_FOUND");
      if (event.status === "CLOSED" || event.status === "ARCHIVED") throw new Error("EVENT_CLOSED");
      const user = await tx.eventUser.create({
        data: {
          username: parsed.data.username.toLowerCase(),
          fullName: parsed.data.fullName,
          passwordHash,
          role: "OPERATOR",
          status: "ACTIVE",
          mustChangePassword: true,
        },
        select: { id: true, username: true, fullName: true, status: true },
      });
      const assignment = await tx.eventOperator.create({
        data: { eventId, userId: user.id },
        include: { user: { select: { id: true, username: true, fullName: true, status: true } } },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_OPERATOR_CREATED",
          entityType: "EventOperator",
          entityId: assignment.id,
          metadata: { eventId, userId: user.id, username: user.username },
        },
      });
      return assignment;
    });
    return NextResponse.json({ operator }, { status: 201, headers });
  } catch (error) {
    if (error instanceof Error && error.message === "EVENT_NOT_FOUND") return NextResponse.json({ error: "Evento não encontrado." }, { status: 404, headers });
    if (error instanceof Error && error.message === "EVENT_CLOSED") return NextResponse.json({ error: "Não é possível cadastrar maquininhas em evento encerrado ou arquivado." }, { status: 409, headers });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Esse login já está em uso. Escolha outro." }, { status: 409, headers });
    }
    return NextResponse.json({ error: "Não foi possível cadastrar a maquininha." }, { status: 500, headers });
  }
}
