import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, SESSION_COOKIE, authPrisma } from "@/lib/auth/session";
import { findAsaasTransfersByExternalReference } from "@/modules/payments/asaas";
import { POST as processTransferWebhook } from "@/app/api/payments/asaas/transfers/webhook/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ publicCode: string }> };
const NO_MATCH_CONFIRMATION_DELAY_MS = 5 * 60 * 1000;

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
}

/**
 * Reconciles a payout using Asaas API queries. It never creates a transfer.
 * A missing transfer ID is recovered by exact externalReference lookup.
 * A no-match result must be repeated after a cooling-off interval before it
 * is treated as a confirmed non-creation and made eligible for a new request.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  if (!validOrigin(request)) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  }
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "CASHIER" || user.status !== "ACTIVE" || user.mustChangePassword || !user.storeId) {
    return NextResponse.json({ error: "Acesso operacional não autorizado." }, { status: 403, headers });
  }

  const { publicCode } = await context.params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(publicCode)) {
    return NextResponse.json({ error: "Cupom não encontrado nesta loja." }, { status: 404, headers });
  }

  try {
    const coupon = await authPrisma.coupon.findFirst({
      where: { publicCode, storeId: user.storeId },
      select: {
        payout: {
          select: {
            id: true,
            status: true,
            providerStatus: true,
            providerFailureReason: true,
            externalReference: true,
            providerTransferId: true,
            transferAttempts: {
              orderBy: { attemptNumber: "desc" },
              select: {
                id: true,
                status: true,
                providerStatus: true,
                providerFailureReason: true,
                providerTransferId: true,
                externalReference: true,
                requestedAt: true,
                lastReconciledAt: true,
              },
            },
          },
        },
      },
    });
    const payout = coupon?.payout;
    const attempt = payout?.transferAttempts[0];
    if (!payout || !attempt) {
      return NextResponse.json({ error: "Não existe transferência registrada para este cupom." }, { status: 404, headers });
    }

    if (!attempt.providerTransferId && !payout.providerTransferId
      && (attempt.providerStatus === "REJECTED" || attempt.providerStatus === "NOT_CREATED_CONFIRMED")
      && ["PROCESSING", "UNKNOWN", "FAILED"].includes(payout.status)
      && ["PROCESSING", "UNKNOWN", "FAILED"].includes(attempt.status)) {
      // Repair legacy partial states left by older code: an explicit provider
      // rejection is definitive even if the aggregate payout stayed PROCESSING.
      if (payout.status !== "FAILED" || attempt.status !== "FAILED") {
        const recovered = await authPrisma.$transaction(async (tx) => {
          const latest = await tx.couponPayoutTransferAttempt.findFirst({
            where: { payoutId: payout.id },
            orderBy: { attemptNumber: "desc" },
            select: { id: true },
          });
          if (latest?.id !== attempt.id) return false;
          const reason = attempt.providerFailureReason
            ?? "O Asaas confirmou que a transferência anterior não foi criada.";
          const payoutUpdated = await tx.couponPayout.updateMany({
            where: { id: payout.id, status: { in: ["PROCESSING", "UNKNOWN", "FAILED"] }, providerTransferId: null },
            data: { status: "FAILED", providerStatus: attempt.providerStatus, providerFailureReason: reason },
          });
          const attemptUpdated = await tx.couponPayoutTransferAttempt.updateMany({
            where: { id: attempt.id, status: { in: ["PROCESSING", "UNKNOWN", "FAILED"] }, providerTransferId: null },
            data: { status: "FAILED", providerStatus: attempt.providerStatus, providerFailureReason: reason },
          });
          if (payoutUpdated.count !== 1 || attemptUpdated.count !== 1) {
            throw new Error("COUPON_PAYOUT_REJECTION_RECOVERY_CONFLICT");
          }
          await tx.auditEvent.create({
            data: {
              action: "COUPON_PAYOUT_REJECTION_STATE_RECOVERED",
              entityType: "CouponPayoutTransferAttempt",
              entityId: attempt.id,
              metadata: { payoutId: payout.id, provider: "ASAAS", providerStatus: attempt.providerStatus, source: "CASHIER_API_REFRESH" },
            },
          });
          return true;
        });
        if (!recovered) {
          return NextResponse.json({
            error: "A solicitação mudou durante a recuperação. Nenhuma nova tentativa foi liberada; atualize novamente.",
          }, { status: 409, headers });
        }
      }
      return NextResponse.json({
        refreshed: true,
        outcome: "FAILED",
        message: attempt.providerFailureReason
          ? "O Asaas recusou a solicitação anterior: " + attempt.providerFailureReason + " Nenhum Pix foi criado. Confira o saldo e tente novamente."
          : "A consulta à API confirmou que a transferência anterior não foi criada. Você já pode fazer uma nova solicitação.",
      }, { headers });
    }

    let transferId = attempt.providerTransferId ?? payout.providerTransferId;
    if (!transferId) {
      if (!attempt.requestedAt) {
        return NextResponse.json({ error: "A solicitação não possui data para conciliação. É necessária revisão administrativa." }, { status: 409, headers });
      }

      const allMatches = await findAsaasTransfersByExternalReference({
        externalReference: attempt.externalReference,
        requestedAt: attempt.requestedAt,
      });
      // externalReference is stable across retries. Exclude IDs already linked
      // to older attempts before correlating a result with the latest attempt.
      const knownTransferIds = new Set(payout.transferAttempts
        .filter((row) => row.id !== attempt.id && row.providerTransferId)
        .map((row) => row.providerTransferId as string));
      const matches = allMatches.filter((row) => row.id && !knownTransferIds.has(row.id));
      if (matches.length > 1) {
        await authPrisma.$transaction(async (tx) => {
          await tx.couponPayoutTransferAttempt.updateMany({
            where: { id: attempt.id, providerTransferId: null, status: { in: ["PROCESSING", "UNKNOWN"] } },
            data: { status: "UNKNOWN", providerStatus: "AMBIGUOUS_PROVIDER_MATCH", lastReconciledAt: new Date() },
          });
          await tx.couponPayout.updateMany({
            where: { id: payout.id, status: { in: ["PROCESSING", "UNKNOWN"] } },
            data: { status: "UNKNOWN", providerStatus: "AMBIGUOUS_PROVIDER_MATCH" },
          });
          await tx.auditEvent.create({
            data: {
              action: "COUPON_PAYOUT_PROVIDER_MATCH_AMBIGUOUS",
              entityType: "CouponPayoutTransferAttempt",
              entityId: attempt.id,
              metadata: { payoutId: payout.id, matchCount: matches.length, provider: "ASAAS", source: "CASHIER_API_REFRESH" },
            },
          });
        });
        return NextResponse.json({
          error: "A API do Asaas encontrou mais de uma transferência com esta referência. Nenhum novo Pix foi enviado; o caso foi bloqueado para conferência administrativa.",
          requiresAdminReview: true,
        }, { status: 409, headers });
      }

      if (matches.length === 0) {
        const now = new Date();
        const priorCheck = attempt.providerStatus === "NOT_FOUND_FIRST_CHECK" ? attempt.lastReconciledAt : null;
        const secondCheckConfirmed = Boolean(priorCheck && now.getTime() - priorCheck.getTime() >= NO_MATCH_CONFIRMATION_DELAY_MS);
        if (!secondCheckConfirmed) {
          await authPrisma.couponPayoutTransferAttempt.updateMany({
            where: { id: attempt.id, providerTransferId: null, status: { in: ["PROCESSING", "UNKNOWN"] } },
            data: { providerStatus: "NOT_FOUND_FIRST_CHECK", lastReconciledAt: now },
          });
          return NextResponse.json({
            refreshed: true,
            outcome: "AWAITING_SECOND_API_CHECK",
            message: "A consulta direta à API do Asaas não encontrou a transferência. Para evitar Pix duplicado, faremos uma segunda conferência após 5 minutos. Atualize novamente depois desse prazo.",
          }, { headers });
        }

        const released = await authPrisma.$transaction(async (tx) => {
          const latest = await tx.couponPayoutTransferAttempt.findFirst({
            where: { payoutId: payout.id },
            orderBy: { attemptNumber: "desc" },
            select: { id: true },
          });
          if (latest?.id !== attempt.id) return false;
          const payoutUpdated = await tx.couponPayout.updateMany({
            where: { id: payout.id, status: { in: ["PROCESSING", "UNKNOWN"] }, providerTransferId: null },
            data: {
              status: "FAILED",
              providerStatus: "NOT_CREATED_CONFIRMED",
              providerFailureReason: "Duas consultas à API do Asaas, separadas por pelo menos 5 minutos, não localizaram a transferência.",
            },
          });
          if (payoutUpdated.count !== 1) return false;
          const updated = await tx.couponPayoutTransferAttempt.updateMany({
            where: {
              id: attempt.id,
              providerTransferId: null,
              status: { in: ["PROCESSING", "UNKNOWN"] },
              providerStatus: "NOT_FOUND_FIRST_CHECK",
            },
            data: {
              status: "FAILED",
              providerStatus: "NOT_CREATED_CONFIRMED",
              providerFailureReason: "Duas consultas à API do Asaas, separadas por pelo menos 5 minutos, não localizaram a transferência.",
              lastReconciledAt: now,
            },
          });
          if (updated.count !== 1) throw new Error("COUPON_PAYOUT_RECONCILIATION_CONFLICT");
          await tx.auditEvent.create({
            data: {
              action: "COUPON_PAYOUT_NOT_CREATED_CONFIRMED",
              entityType: "CouponPayoutTransferAttempt",
              entityId: attempt.id,
              metadata: { payoutId: payout.id, provider: "ASAAS", verificationCount: 2, intervalMs: now.getTime() - priorCheck!.getTime() },
            },
          });
          return true;
        });
        if (!released) {
          return NextResponse.json({
            error: "A solicitação mudou durante a conferência. Nenhuma nova tentativa foi liberada; atualize a situação novamente.",
          }, { status: 409, headers });
        }
        return NextResponse.json({
          refreshed: true,
          outcome: "FAILED",
          message: "Duas consultas à API do Asaas não localizaram a transferência. A solicitação foi liberada para uma nova tentativa; nenhum pagamento foi baixado.",
        }, { headers });
      }

      transferId = matches[0].id ?? null;
      if (!transferId) {
        return NextResponse.json({ error: "A API retornou uma transferência sem identificador. Nenhum novo Pix foi enviado." }, { status: 502, headers });
      }
      const attached = await authPrisma.$transaction(async (tx) => {
        const latest = await tx.couponPayoutTransferAttempt.findFirst({
          where: { payoutId: payout.id },
          orderBy: { attemptNumber: "desc" },
          select: { id: true },
        });
        const result = await tx.couponPayoutTransferAttempt.updateMany({
          where: { id: attempt.id, providerTransferId: null, status: { in: ["PROCESSING", "UNKNOWN"] } },
          data: { providerTransferId: transferId, provider: "ASAAS", providerStatus: "RECOVERED_BY_API", lastReconciledAt: new Date() },
        });
        if (result.count === 1 && latest?.id === attempt.id) {
          await tx.couponPayout.updateMany({
            where: { id: payout.id, status: { in: ["PROCESSING", "UNKNOWN"] }, providerTransferId: null },
            data: { providerTransferId: transferId, provider: "ASAAS", providerStatus: "RECOVERED_BY_API" },
          });
        }
        return result.count;
      });
      if (attached !== 1) {
        return NextResponse.json({ error: "A solicitação mudou durante a conciliação. Atualize novamente antes de qualquer ação." }, { status: 409, headers });
      }
    }

    const token = process.env.ASAAS_PIX_EXIT_WEBHOOK_TOKEN?.trim();
    if (!token || token.length < 32) {
      return NextResponse.json({ error: "A consulta encontrou a transferência, mas a rotina interna de atualização não está configurada. O identificador foi recuperado e nenhuma nova transferência foi criada." }, { status: 503, headers });
    }

    // This is an internal call after a direct API lookup, not an incoming Asaas webhook.
    // The shared processor performs the canonical GET /transfers/{id} and atomic payout update.
    const internalRequest = new NextRequest("https://internal.invalid/api/payments/asaas/transfers/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "asaas-access-token": token },
      body: JSON.stringify({
        id: "cashier_api_refresh_" + randomUUID(),
        event: "TRANSFER_PENDING",
        transfer: { id: transferId, externalReference: payout.externalReference },
      }),
    });
    const processed = await processTransferWebhook(internalRequest);
    const result = await processed.json().catch(() => ({})) as { outcome?: string; error?: string };
    if (!processed.ok) {
      return NextResponse.json({
        error: result.error ?? "Não foi possível atualizar a transferência consultada no Asaas.",
      }, { status: processed.status, headers });
    }

    return NextResponse.json({
      refreshed: true,
      outcome: result.outcome ?? "UPDATED",
      message: "A situação foi consultada diretamente na API do Asaas. Nenhuma nova transferência foi criada.",
    }, { headers });
  } catch (error) {
    if (error instanceof Error && ["COUPON_PAYOUT_RECONCILIATION_CONFLICT", "COUPON_PAYOUT_REJECTION_RECOVERY_CONFLICT"].includes(error.message)) {
      return NextResponse.json({
        error: "A solicitação mudou durante a conferência. Nenhuma nova tentativa foi liberada; atualize a situação novamente.",
      }, { status: 409, headers });
    }
    return NextResponse.json({ error: "Não foi possível consultar a API do Asaas agora. A solicitação original foi preservada e nenhum novo Pix foi enviado." }, { status: 502, headers });
  }
}
