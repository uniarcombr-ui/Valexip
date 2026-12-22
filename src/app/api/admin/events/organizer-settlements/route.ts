import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/events-prisma/client";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

async function requireAdmin(request: NextRequest) {
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  if (user.role !== "ADMIN" || user.status !== "ACTIVE" || user.mustChangePassword) {
    return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  }
  return { user };
}

const settlementSchema = z.object({
  occurrenceId: z.string().trim().min(1).max(128),
  recipientName: z.string().trim().min(1).max(160),
}).strict();

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;

  const occurrences = await eventsPrisma.eventOccurrence.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      event: { select: { name: true } },
      payments: {
        where: { status: "CONFIRMED" },
        select: { distribution: { select: { organizerShareCents: true } } },
      },
      organizerSettlements: {
        select: { id: true, amountCents: true, recipientName: true, paidAt: true, confirmedByAdmin: { select: { username: true } } },
      },
    },
  });

  const settlements = occurrences.map((occurrence) => {
    const accruedCents = occurrence.payments.reduce(
      (sum, payment) => sum + (payment.distribution?.organizerShareCents ?? 0),
      0,
    );
    const settledCents = occurrence.organizerSettlements.reduce((sum, item) => sum + item.amountCents, 0);
    return {
      occurrenceId: occurrence.id,
      occurrenceName: occurrence.name,
      eventName: occurrence.event.name,
      accruedCents,
      settledCents,
      pendingCents: Math.max(0, accruedCents - settledCents),
      settlements: occurrence.organizerSettlements,
    };
  });

  return NextResponse.json({ settlements, generatedAt: new Date().toISOString() }, { headers });
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers });
  }
  const parsed = settlementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe a ocasião e somente o nome da pessoa que recebeu o pagamento." }, { status: 400, headers });
  }

  try {
    const result = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "EventOccurrence" WHERE "id" = ${parsed.data.occurrenceId} FOR UPDATE`;
      const occurrence = await tx.eventOccurrence.findUnique({ where: { id: parsed.data.occurrenceId }, select: { id: true } });
      if (!occurrence) return { kind: "NOT_FOUND" as const };

      const existing = await tx.eventOrganizerSettlement.findUnique({ where: { occurrenceId: occurrence.id } });
      if (existing) return { kind: "ALREADY_SETTLED" as const };

      const distribution = await tx.eventPaymentDistribution.aggregate({
        where: { payment: { occurrenceId: occurrence.id, status: "CONFIRMED" } },
        _sum: { organizerShareCents: true },
      });
      const amountCents = distribution._sum.organizerShareCents ?? 0;
      if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return { kind: "NO_BALANCE" as const };

      const settlement = await tx.eventOrganizerSettlement.create({
        data: {
          occurrenceId: occurrence.id,
          amountCents,
          recipientName: parsed.data.recipientName,
          idempotencyKey: `organizer-settlement:${occurrence.id}`,
          confirmedByAdminId: auth.user.id,
          paidAt: new Date(),
        },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_ORGANIZER_SHARE_SETTLED",
          entityType: "EventOrganizerSettlement",
          entityId: settlement.id,
          metadata: {
            occurrenceId: occurrence.id,
            amountCents,
            recipientName: parsed.data.recipientName,
          },
        },
      });
      return { kind: "SETTLED" as const, settlement };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 15_000, timeout: 30_000 });

    if (result.kind === "NOT_FOUND") return NextResponse.json({ error: "Ocasião não encontrada." }, { status: 404, headers });
    if (result.kind === "ALREADY_SETTLED") return NextResponse.json({ error: "A parcela do evento já foi liquidada para esta ocasião." }, { status: 409, headers });
    if (result.kind === "NO_BALANCE") return NextResponse.json({ error: "Não existe saldo confirmado disponível para liquidação." }, { status: 409, headers });
    return NextResponse.json({ status: "SETTLED", settlement: result.settlement }, { status: 201, headers });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "A liquidação desta ocasião já foi registrada." }, { status: 409, headers });
    }
    return NextResponse.json({ error: "Não foi possível registrar o pagamento do evento." }, { status: 500, headers });
  }
}
