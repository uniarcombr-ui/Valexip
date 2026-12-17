import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ publicCode: string }> };

const schema = z.object({
  receiptCode: z.string().regex(/^MVP-[A-Z0-9]{20}$/),
  outcome: z.enum(["SENT", "FAILED"]),
  detail: z.string().trim().max(500).optional(),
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

export async function POST(request: NextRequest, context: RouteContext) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "CASHIER" || user.status !== "ACTIVE" || user.mustChangePassword || !user.storeId) {
    return NextResponse.json({ error: "Somente a maquininha ativa da loja pode registrar a impressão." }, { status: 403, headers });
  }

  const { publicCode } = await context.params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(publicCode)) return NextResponse.json({ error: "Cupom não encontrado nesta loja." }, { status: 404, headers });
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Evento de impressão inválido." }, { status: 400, headers });

  try {
    const receipt = await authPrisma.couponPayoutReceipt.findFirst({
      where: {
        receiptCode: parsed.data.receiptCode,
        storeId: user.storeId,
        payout: {
          kind: "CUSTOMER_REDEMPTION",
          status: "PAID",
          coupon: { publicCode, storeId: user.storeId },
        },
      },
      select: { id: true, snapshot: true },
    });
    if (!receipt || (receipt.snapshot as { digitalOnly?: boolean }).digitalOnly) {
      return NextResponse.json({ error: "Comprovante físico não encontrado para esta operação da maquininha." }, { status: 404, headers });
    }

    await authPrisma.couponPayoutReceiptPrintEvent.create({
      data: {
        receiptId: receipt.id,
        outcome: parsed.data.outcome,
        detail: parsed.data.detail ?? null,
      },
    });
    return NextResponse.json({ recorded: true }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível registrar o resultado da impressão." }, { status: 500, headers });
  }
}
