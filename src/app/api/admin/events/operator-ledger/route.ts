import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/events-prisma/client";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";
import { confirmOperatorCashSettlement, getOutstandingBalance, recordPartialCashReceipt } from "@/modules/events/operator-ledger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

async function requireAdmin(request: NextRequest) {
  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  if (user.role !== "ADMIN" || user.status !== "ACTIVE" || user.mustChangePassword) {
    return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  }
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

const actionSchema = z.object({
  action: z.enum(["FULL_SETTLEMENT", "PARTIAL_RECEIPT"]),
  userId: z.string().trim().min(1).max(128),
  amountCents: z.number().int().positive().safe(),
  idempotencyKey: z.string().trim().min(16).max(200),
  reference: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
}).strict();

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const userId = request.nextUrl.searchParams.get("userId")?.trim();
  const operators = await eventsPrisma.eventUser.findMany({
    where: { role: "OPERATOR", ...(userId ? { id: userId } : {}) },
    select: {
      id: true, username: true, fullName: true, status: true, blockReason: true,
      operatedEvents: { where: { active: true }, select: { event: { select: { id: true, name: true } } } },
    },
    orderBy: [{ username: "asc" }],
  });
  const ids = operators.map((operator) => operator.id);
  const [totals, entries] = await Promise.all([
    eventsPrisma.eventOperatorLedgerEntry.groupBy({
      by: ["userId", "entryType"],
      where: { userId: { in: ids } },
      _sum: { amountCents: true },
    }),
    eventsPrisma.eventOperatorLedgerEntry.findMany({
      where: { userId: { in: ids } },
      orderBy: [{ createdAt: "desc" }],
      take: 1000,
      include: {
        event: { select: { id: true, name: true } },
        occurrence: { select: { id: true, name: true } },
        coupon: { select: { id: true, publicCode: true } },
        confirmedBy: { select: { id: true, username: true } },
      },
    }),
  ]);
  const summary = operators.map((operator) => {
    const own = totals.filter((row) => row.userId === operator.id);
    const sum = (type: string) => own.find((row) => row.entryType === type)?._sum.amountCents ?? 0;
    const debtCents = sum("CASH_RECEIPT_DEBT");
    const settledCents = sum("CASH_SETTLEMENT");
    return {
      ...operator,
      debtCents,
      settledCents,
      outstandingCents: Math.max(0, debtCents - settledCents),
      partialReceiptsCents: sum("PARTIAL_CASH_RECEIPT"),
      entries: entries.filter((entry) => entry.userId === operator.id),
    };
  });
  return NextResponse.json({ operators: summary, generatedAt: new Date().toISOString() }, { headers });
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe os dados válidos da prestação de contas." }, { status: 400, headers });
  const input = { ...parsed.data, confirmedByUserId: auth.user.id };
  try {
    const result = parsed.data.action === "FULL_SETTLEMENT"
      ? await confirmOperatorCashSettlement(input)
      : await recordPartialCashReceipt(input);
    return NextResponse.json({
      entry: result.entry,
      outstandingCents: result.outstandingCents,
      replayed: result.replayed,
    }, { status: result.replayed ? 200 : 201, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_OPERATOR_LEDGER_USER_NOT_FOUND") return NextResponse.json({ error: "Operador não encontrado." }, { status: 404, headers });
    if (code === "EVENT_OPERATOR_LEDGER_SETTLEMENT_MUST_BE_FULL") return NextResponse.json({ error: "A quitação deve corresponder exatamente ao saldo integral pendente. Registre valores menores como recebimento parcial informativo." }, { status: 409, headers });
    if (code === "EVENT_OPERATOR_LEDGER_SETTLEMENT_EXCEEDS_BALANCE") return NextResponse.json({ error: "O valor informado excede o saldo pendente." }, { status: 409, headers });
    if (code === "EVENT_OPERATOR_LEDGER_IDEMPOTENCY_CONFLICT") return NextResponse.json({ error: "Esta chave já foi utilizada em outra operação." }, { status: 409, headers });
    if (code === "EVENT_OPERATOR_LEDGER_ADMIN_FORBIDDEN") return NextResponse.json({ error: "Administrador não autorizado." }, { status: 403, headers });
    return NextResponse.json({ error: "Não foi possível registrar a prestação de contas." }, { status: 500, headers });
  }
}
