import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ publicCode: string }> };

const schema = z.object({
  idempotencyKey: z.string().trim().min(16).max(200),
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

/** Confirms physical delivery and credits the issuing store in one serializable transaction. */
export async function POST(request: NextRequest, context: RouteContext) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "CASHIER" || user.status !== "ACTIVE" || user.mustChangePassword || !user.storeId) {
    return NextResponse.json({ error: "Acesso operacional não autorizado." }, { status: 403, headers });
  }

  const storeId = user.storeId;
  const { publicCode } = await context.params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(publicCode)) {
    return NextResponse.json({ error: "Título não encontrado nesta loja." }, { status: 404, headers });
  }
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Chave de operação inválida." }, { status: 400, headers });

  try {
    const result = await authPrisma.$transaction(async (tx) => {
      const coupons = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Coupon"
        WHERE "publicCode" = ${publicCode} AND "storeId" = ${storeId}
        FOR UPDATE
      `;
      const couponId = coupons[0]?.id;
      if (!couponId) throw new Error("COUPON_NOT_FOUND");

      const existing = await tx.storeWalletLedgerEntry.findUnique({
        where: { couponId },
        select: { id: true, amountCents: true, receiptCode: true, idempotencyKey: true, createdAt: true, storeId: true, actorId: true },
      });
      if (existing) {
        if (existing.idempotencyKey !== parsed.data.idempotencyKey || existing.storeId !== user.storeId) {
          throw new Error("COUPON_DELIVERY_ALREADY_CONFIRMED");
        }
        return { entry: existing, replayed: true };
      }

      const coupon = await tx.coupon.findUnique({
        where: { id: couponId },
        select: {
          id: true, publicCode: true, storeId: true, prizeModality: true, status: true,
          customerRedemptionDeadline: true,
          batch: { select: { sequenceNumber: true, status: true, prizePerWinnerCents: true } },
          store: { select: { name: true } },
        },
      });
      if (!coupon) throw new Error("COUPON_NOT_FOUND");
      if (coupon.prizeModality !== "GOODS") throw new Error("COUPON_PRIZE_MODALITY_MISMATCH");
      if (coupon.status !== "WINNER" || coupon.batch.status !== "DRAWN") throw new Error("COUPON_NOT_REDEEMABLE");
      if (!coupon.customerRedemptionDeadline || coupon.customerRedemptionDeadline <= new Date()) throw new Error("COUPON_REDEMPTION_EXPIRED");
      const amountCents = coupon.batch.prizePerWinnerCents;
      if (!amountCents || !Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error("COUPON_PRIZE_AMOUNT_UNAVAILABLE");

      const receiptCode = "APE-" + randomBytes(10).toString("hex").toUpperCase();
      const entry = await tx.storeWalletLedgerEntry.create({
        data: {
          storeId,
          couponId: coupon.id,
          actorId: user.id,
          entryType: "GOODS_DELIVERY_CREDIT",
          amountCents,
          idempotencyKey: parsed.data.idempotencyKey,
          receiptCode,
          metadata: {
            publicCode: coupon.publicCode,
            batchSequence: coupon.batch.sequenceNumber,
            storeName: coupon.store.name,
            deliveryConfirmedAt: new Date().toISOString(),
          },
        },
      });
      const updated = await tx.coupon.updateMany({
        where: { id: coupon.id, status: "WINNER", prizeModality: "GOODS" },
        data: { status: "REDEEMED", redeemedAt: new Date() },
      });
      if (updated.count !== 1) throw new Error("COUPON_DELIVERY_STATE_CONFLICT");

      await tx.auditEvent.create({
        data: {
          action: "COUPON_GOODS_DELIVERY_CONFIRMED",
          entityType: "Coupon",
          entityId: coupon.id,
          metadata: { storeId, actorId: user.id, amountCents, receiptCode, ledgerEntryId: entry.id },
        },
      });
      return { entry, replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 15000, timeout: 30000 });

    return NextResponse.json({
      delivery: {
        confirmed: true,
        receiptCode: result.entry.receiptCode,
        amountCents: result.entry.amountCents,
        creditedToStoreWallet: true,
        createdAt: result.entry.createdAt.toISOString(),
      },
      replayed: result.replayed,
      message: result.replayed
        ? "Esta entrega já havia sido confirmada. Nenhum novo crédito foi criado."
        : "Entrega confirmada e crédito registrado na carteira da loja. Nenhuma transferência Pix foi realizada.",
    }, { status: result.replayed ? 200 : 201, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "COUPON_NOT_FOUND") return NextResponse.json({ error: "Título não encontrado nesta loja." }, { status: 404, headers });
    if (code === "COUPON_PRIZE_MODALITY_MISMATCH") return NextResponse.json({ error: "Este título não corresponde à modalidade Prêmio Mercadoria." }, { status: 409, headers });
    if (code === "COUPON_NOT_REDEEMABLE") return NextResponse.json({ error: "Este título não está disponível para entrega." }, { status: 409, headers });
    if (code === "COUPON_REDEMPTION_EXPIRED") return NextResponse.json({ error: "O prazo de resgate deste prêmio terminou." }, { status: 410, headers });
    if (code === "COUPON_PRIZE_AMOUNT_UNAVAILABLE") return NextResponse.json({ error: "O valor do prêmio não está disponível para creditar a carteira." }, { status: 409, headers });
    if (code === "COUPON_DELIVERY_ALREADY_CONFIRMED") return NextResponse.json({ error: "A entrega deste título já foi confirmada anteriormente." }, { status: 409, headers });
    if (code === "COUPON_DELIVERY_STATE_CONFLICT") return NextResponse.json({ error: "O título mudou durante a confirmação. Atualize a consulta antes de tentar novamente." }, { status: 409, headers });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Esta operação já foi registrada. Consulte novamente o título." }, { status: 409, headers });
    }
    return NextResponse.json({ error: "Não foi possível confirmar a entrega. Nenhum crédito ou transferência deve ser presumido." }, { status: 500, headers });
  }
}
