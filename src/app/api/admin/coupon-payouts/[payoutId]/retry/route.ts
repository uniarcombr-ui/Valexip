import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, SESSION_COOKIE, authPrisma } from "@/lib/auth/session";
import { decryptStorePixKey } from "@/lib/wallet/store-pix-key";
import { normalizePixKeyForComparison, type PixKeyType } from "@/lib/wallet/pix-key";
import { createAsaasPixTransfer, getAsaasTransfer } from "@/modules/payments/asaas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ payoutId: string }> };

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
  if (!validOrigin(request)) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  }
  const cookieHeader = request.headers.get("cookie") ?? "";
  const headerSession = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  const sessionToken = request.cookies?.get(SESSION_COOKIE)?.value ?? headerSession;
  const user = await getSessionUser(sessionToken);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "ADMIN" || user.status !== "ACTIVE" || user.mustChangePassword) {
    return NextResponse.json({ error: "Somente um Administrador Geral ativo pode autorizar uma nova tentativa." }, { status: 403, headers });
  }

  const { payoutId } = await context.params;
  if (!payoutId || payoutId.length > 128) {
    return NextResponse.json({ error: "Solicitação de prêmio inválida." }, { status: 400, headers });
  }
  let raw: unknown;
  try { raw = await request.json(); }
  catch { return NextResponse.json({ error: "Informe o motivo da nova tentativa." }, { status: 400, headers }); }
  const reason = raw && typeof raw === "object" && "reason" in raw && typeof raw.reason === "string"
    ? raw.reason.trim() : "";
  if (reason.length < 10 || reason.length > 500) {
    return NextResponse.json({ error: "O motivo deve conter entre 10 e 500 caracteres." }, { status: 400, headers });
  }

  try {
    const payout = await authPrisma.couponPayout.findUnique({
      where: { id: payoutId },
      include: {
        transferAttempts: { orderBy: { attemptNumber: "desc" }, take: 1 },
      },
    });
    const previous = payout?.transferAttempts[0];
    if (!payout || !previous || payout.status !== "FAILED" || previous.status !== "FAILED"
      || !previous.providerTransferId || !previous.pixKeyCiphertext || !previous.pixKeyType) {
      return NextResponse.json({ error: "Só é possível reprocessar uma transferência com falha terminal confirmada e registro completo." }, { status: 409, headers });
    }

    // Re-query the canonical provider transfer immediately before authorizing a retry.
    const canonical = await getAsaasTransfer(previous.providerTransferId);
    if (canonical.id !== previous.providerTransferId
      || canonical.externalReference !== payout.externalReference
      || canonical.operationType !== "PIX"
      || Math.round((canonical.value ?? 0) * 100) !== previous.amountCents
      || !["FAILED", "CANCELLED"].includes(canonical.status?.toUpperCase() ?? "")) {
      return NextResponse.json({ error: "O Asaas não confirmou falha terminal. Nenhuma nova transferência foi criada." }, { status: 409, headers });
    }
    if (!canonical.bankAccount?.pixAddressKey) {
      return NextResponse.json({ error: "Não foi possível confirmar o destino Pix da transferência anterior." }, { status: 409, headers });
    }
    const expectedKey = normalizePixKeyForComparison(
      decryptStorePixKey(previous.pixKeyCiphertext), previous.pixKeyType as PixKeyType,
    );
    const actualKey = normalizePixKeyForComparison(
      canonical.bankAccount.pixAddressKey, previous.pixKeyType as PixKeyType,
    );
    if (expectedKey !== actualKey) {
      return NextResponse.json({ error: "O destino Pix da transferência anterior diverge do registro interno." }, { status: 409, headers });
    }

    const reserved = await authPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "CouponPayout" WHERE "id" = ${payout.id} FOR UPDATE`;
      const actor = await tx.user.findUnique({
        where: { id: user.id }, select: { id: true, role: true, status: true },
      });
      if (!actor || actor.role !== "ADMIN" || actor.status !== "ACTIVE") {
        throw new Error("COUPON_PAYOUT_RETRY_FORBIDDEN");
      }
      const current = await tx.couponPayout.findUnique({
        where: { id: payout.id },
        include: { transferAttempts: { orderBy: { attemptNumber: "desc" }, take: 1 } },
      });
      const latest = current?.transferAttempts[0];
      if (!current || current.status !== "FAILED" || !latest
        || latest.id !== previous.id || latest.status !== "FAILED"
        || latest.providerTransferId !== previous.providerTransferId) {
        throw new Error("COUPON_PAYOUT_RETRY_STATE_CHANGED");
      }
      const now = new Date();
      const attempt = await tx.couponPayoutTransferAttempt.create({
        data: {
          payoutId: current.id,
          attemptNumber: latest.attemptNumber + 1,
          idempotencyKey: "coupon-payout-attempt:" + current.id + ":" + (latest.attemptNumber + 1),
          externalReference: current.externalReference,
          provider: "ASAAS",
          status: "PROCESSING",
          amountCents: latest.amountCents,
          pixKeyCiphertext: latest.pixKeyCiphertext,
          pixKeyMasked: latest.pixKeyMasked,
          pixKeyType: latest.pixKeyType,
          requestedAt: now,
          authorizedById: actor.id,
          authorizedAt: now,
          authorizationReason: reason,
        },
      });
      await tx.couponPayout.update({
        where: { id: current.id },
        data: {
          status: "PROCESSING",
          providerTransferId: null,
          providerStatus: "RETRY_AUTHORIZED",
          providerReceiptUrl: null,
          providerFailureReason: null,
          requestedAt: now,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: actor.id,
          action: "COUPON_PAYOUT_RETRY_AUTHORIZED",
          entityType: "CouponPayoutTransferAttempt",
          entityId: attempt.id,
          metadata: {
            payoutId: current.id, previousAttemptId: latest.id,
            previousTransferId: latest.providerTransferId,
            attemptNumber: attempt.attemptNumber, amountCents: attempt.amountCents,
            externalReference: current.externalReference, reason,
          },
        },
      });
      return { attempt, payout: current };
    }, { isolationLevel: "Serializable", maxWait: 15_000, timeout: 30_000 });

    // The prior transfer was canonically confirmed terminal before this new POST.
    // A timeout here remains PROCESSING and must be reconciled, never blindly resent.
    const transfer = await createAsaasPixTransfer({
      amountCents: reserved.attempt.amountCents,
      pixKey: decryptStorePixKey(reserved.attempt.pixKeyCiphertext!),
      pixKeyType: reserved.attempt.pixKeyType as PixKeyType,
      externalReference: reserved.attempt.externalReference,
      description: "MEU VALE PIX - reprocessamento autorizado de prêmio",
    });
    await authPrisma.$transaction(async (tx) => {
      const attached = await tx.couponPayoutTransferAttempt.updateMany({
        where: { id: reserved.attempt.id, providerTransferId: null, status: "PROCESSING" },
        data: { providerTransferId: transfer.id, providerStatus: transfer.status ?? "PENDING" },
      });
      if (attached.count === 1) {
        await tx.couponPayout.updateMany({
          where: { id: reserved.payout.id, status: "PROCESSING", providerTransferId: null },
          data: { providerTransferId: transfer.id, providerStatus: transfer.status ?? "PENDING" },
        });
      }
    });
    return NextResponse.json({
      payoutId: reserved.payout.id,
      attempt: { id: reserved.attempt.id, attemptNumber: reserved.attempt.attemptNumber, status: "PROCESSING" },
      message: "Nova tentativa registrada. O prêmio só será baixado após confirmação do Asaas.",
    }, { status: 202, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "COUPON_PAYOUT_RETRY_FORBIDDEN") return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });
    if (code === "COUPON_PAYOUT_RETRY_STATE_CHANGED") return NextResponse.json({ error: "A solicitação mudou de estado. Atualize a consulta antes de tentar novamente." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível concluir a autorização. Se o envio ao Asaas já começou, consulte a conciliação antes de qualquer nova tentativa." }, { status: 502, headers });
  }
}
