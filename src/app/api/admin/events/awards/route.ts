import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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
  } catch { return false; }
}

async function requireAdmin(request: NextRequest) {
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  if (user.role !== "ADMIN" || user.status !== "ACTIVE" || user.mustChangePassword) {
    return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  }
  return { user };
}

const confirmationSchema = z.object({
  awardId: z.string().trim().min(1).max(128),
  recipientName: z.string().trim().min(1).max(160),
}).strict();

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const awards = await eventsPrisma.eventPrizeAward.findMany({
    where: { status: "PENDING", occurrencePrize: { prizeType: "PHYSICAL" } },
    orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, status: true, drawnAt: true, expiresAt: true,
      coupon: { select: { publicCode: true } },
      occurrence: { select: { id: true, name: true, event: { select: { id: true, name: true } } } },
      occurrencePrize: { select: { id: true, name: true, prizeType: true, declaredValueCents: true } },
    },
  });
  return NextResponse.json({ awards, generatedAt: new Date().toISOString() }, { headers });
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = confirmationSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe somente o prêmio e o nome da pessoa ganhadora." }, { status: 400, headers });

  try {
    const result = await eventsPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "EventPrizeAward" WHERE "id" = ${parsed.data.awardId} FOR UPDATE`;
      const award = await tx.eventPrizeAward.findUnique({
        where: { id: parsed.data.awardId },
        include: { occurrencePrize: true, coupon: true },
      });
      if (!award) return { kind: "NOT_FOUND" as const };
      if (award.occurrencePrize.prizeType !== "PHYSICAL") return { kind: "NOT_PHYSICAL" as const };
      if (award.status === "EXPIRED" || award.expiresAt <= new Date()) {
        if (award.status === "PENDING") {
          await tx.eventPrizeAward.update({ where: { id: award.id }, data: { status: "EXPIRED" } });
          await tx.eventAuditEvent.create({
            data: {
              actorId: auth.user.id,
              action: "EVENT_PRIZE_AWARD_EXPIRED",
              entityType: "EventPrizeAward",
              entityId: award.id,
              metadata: { couponId: award.couponId, occurrenceId: award.occurrenceId, occurrencePrizeId: award.occurrencePrizeId },
            },
          });
        }
        return { kind: "EXPIRED" as const };
      }
      if (award.status !== "PENDING") return { kind: "ALREADY_PROCESSED" as const };

      const now = new Date();
      const changed = await tx.eventPrizeAward.updateMany({
        where: { id: award.id, status: "PENDING", expiresAt: { gt: now } },
        data: {
          status: "DELIVERED",
          redeemedAt: now,
          recipientName: parsed.data.recipientName,
          confirmedByAdminId: auth.user.id,
        },
      });
      if (changed.count !== 1) return { kind: "ALREADY_PROCESSED" as const };

      await tx.eventCoupon.updateMany({
        where: { id: award.couponId, status: "WINNER" },
        data: { status: "REDEEMED" },
      });
      await tx.eventAuditEvent.create({
        data: {
          actorId: auth.user.id,
          action: "EVENT_PHYSICAL_PRIZE_DELIVERY_CONFIRMED",
          entityType: "EventPrizeAward",
          entityId: award.id,
          metadata: {
            couponId: award.couponId,
            occurrenceId: award.occurrenceId,
            occurrencePrizeId: award.occurrencePrizeId,
            recipientName: parsed.data.recipientName,
            declaredValueCents: award.occurrencePrize.declaredValueCents,
          },
        },
      });
      return { kind: "CONFIRMED" as const, redeemedAt: now.toISOString() };
    }, { isolationLevel: "Serializable", maxWait: 15_000, timeout: 30_000 });

    if (result.kind === "NOT_FOUND") return NextResponse.json({ error: "Prêmio não encontrado." }, { status: 404, headers });
    if (result.kind === "NOT_PHYSICAL") return NextResponse.json({ error: "Este fluxo é exclusivo para prêmios físicos." }, { status: 409, headers });
    if (result.kind === "EXPIRED") return NextResponse.json({ error: "O prazo de resgate deste prêmio expirou." }, { status: 409, headers });
    if (result.kind === "ALREADY_PROCESSED") return NextResponse.json({ error: "Este prêmio já foi processado e não pode receber outra baixa." }, { status: 409, headers });
    return NextResponse.json({ status: "DELIVERED", redeemedAt: result.redeemedAt }, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível confirmar a entrega do prêmio." }, { status: 500, headers });
  }
}
