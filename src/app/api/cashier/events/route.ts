import { NextRequest, NextResponse } from "next/server";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

export async function GET(request: NextRequest) {
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "OPERATOR" || user.status !== "ACTIVE" || user.mustChangePassword) {
    return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });
  }

  const events = await eventsPrisma.event.findMany({
    where: {
      status: "ACTIVE",
      operators: { some: { userId: user.id, active: true } },
      occurrences: { some: { status: "ACTIVE" } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      mode: true,
      startsAt: true,
      endsAt: true,
      occurrences: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          description: true,
          mode: true,
          status: true,
          startsAt: true,
          endsAt: true,
          prizes: {
            where: { status: "ACTIVE", queue: { is: { status: "ACTIVE" } } },
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              sourcePrizeId: true,
              name: true,
              description: true,
              imageUrl: true,
              prizeType: true,
              declaredValueCents: true,
              redemptionInstructions: true,
              fundingSource: true,
              participationMode: true,
              paidPriceCents: true,
              targetGroupSize: true,
              winnersPerGroup: true,
              queue: {
                select: {
                  id: true,
                  status: true,
                  groups: {
                    where: { status: "OPEN" },
                    take: 1,
                    orderBy: { sequence: "desc" },
                    select: { id: true, sequence: true, targetGroupSize: true, eligibleCount: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  return NextResponse.json({ events }, { headers });
}
