import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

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
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000).nullable().optional(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  mode: z.enum(["PAID", "FREE"]).default("FREE"),
}).strict().refine((value) => !value.startsAt || !value.endsAt || new Date(value.endsAt) > new Date(value.startsAt), {
  message: "A data final deve ser posterior à data inicial.",
  path: ["endsAt"],
});

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const events = await eventsPrisma.event.findMany({
    orderBy: [{ createdAt: "desc" }],
    include: {
      operators: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, username: true, fullName: true, status: true } } } },
      prizes: { orderBy: { createdAt: "asc" }, include: { queues: { orderBy: { createdAt: "desc" }, include: { groups: { orderBy: { sequence: "desc" }, take: 1 } } } } },
      occurrences: {
        orderBy: { createdAt: "desc" },
        include: {
          prizes: {
            orderBy: { createdAt: "asc" },
            include: { queue: { include: { groups: { orderBy: { sequence: "desc" }, take: 1 } } } },
          },
        },
      },
    },
  });
  return NextResponse.json({ events }, { headers });
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe os dados válidos do evento." }, { status: 400, headers });

  try {
    const event = await eventsPrisma.$transaction(async (tx) => {
      const created = await tx.event.create({
        data: {
          name: parsed.data.name,
          description: parsed.data.description ?? null,
          startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
          endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
          mode: parsed.data.mode,
          status: "PAUSED",
          createdById: auth.user.id,
        },
        include: { operators: { include: { user: { select: { id: true, username: true, fullName: true } } } } },
      });
      await tx.eventOccurrence.create({
        data: {
          eventId: created.id,
          name: created.name,
          description: created.description,
          startsAt: created.startsAt,
          endsAt: created.endsAt,
          mode: created.mode,
          status: "PAUSED",
          createdById: auth.user.id,
        },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_CREATED",
          entityType: "Event",
          entityId: created.id,
          metadata: { name: created.name, mode: created.mode },
        },
      });
      return created;
    });
    return NextResponse.json({ event }, { status: 201, headers });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Já existe um usuário com esse login. Escolha outro nome de usuário." }, { status: 409, headers });
    }
    return NextResponse.json({ error: "Não foi possível criar o evento e o usuário operador." }, { status: 500, headers });
  }
}
