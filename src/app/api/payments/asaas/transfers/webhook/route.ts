import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authPrisma } from "@/lib/auth/session";
import { decryptStorePixKey } from "@/lib/wallet/store-pix-key";
import { normalizePixKeyForComparison, type PixKeyType } from "@/lib/wallet/pix-key";
import { getAsaasTransfer } from "@/modules/payments/asaas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TransferNotification = {
  id?: string;
  event?: string;
  transfer?: { id?: string; externalReference?: string };
};

function response(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function validToken(received: string | null, expected: string) {
  if (!received) return false;
  const a = Buffer.from(received), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** A webhook can update only the exact transfer attempt identified by the provider transfer ID. */
export async function POST(request: NextRequest) {
  const token = process.env.ASAAS_PIX_EXIT_WEBHOOK_TOKEN?.trim();
  if (!token || token.length < 32) return response({ error: "Webhook não configurado." }, 503);
  if (!validToken(request.headers.get("asaas-access-token"), token)) {
    return response({ error: "Autenticação inválida." }, 401);
  }

  let raw: string;
  let body: TransferNotification;
  try {
    raw = await request.text();
    body = JSON.parse(raw) as TransferNotification;
  } catch {
    return response({ error: "Payload inválido." }, 400);
  }

  const notificationId = body.id?.trim();
  const notificationEvent = body.event?.trim().toUpperCase();
  if (!notificationId || !notificationEvent) {
    return response({ error: "Evento Asaas incompleto." }, 400);
  }

  // Asaas may deliver payment notifications to a shared webhook URL.
  // Acknowledge unrelated event types before validating transfer-only fields.
  // Payment events are processed exclusively by /api/payments/asaas/webhook.
  const acceptedEvents = new Set([
    "TRANSFER_CREATED", "TRANSFER_PENDING", "TRANSFER_IN_BANK_PROCESSING",
    "TRANSFER_BLOCKED", "TRANSFER_DONE", "TRANSFER_FAILED", "TRANSFER_CANCELLED",
  ]);
  if (!acceptedEvents.has(notificationEvent)) {
    return response({ received: true, ignored: true }, 200);
  }

  const transferId = body.transfer?.id?.trim();
  const externalReference = body.transfer?.externalReference?.trim();
  if (!transferId || !externalReference) {
    return response({ error: "Evento de transferência incompleto." }, 400);
  }

  try {
    // The notification is only a wake-up signal. Always fetch canonical provider state.
    const transfer = await getAsaasTransfer(transferId);
    if (transfer.id !== transferId || transfer.externalReference !== externalReference) {
      return response({ error: "A transferência consultada não corresponde à notificação." }, 409);
    }
    if (transfer.operationType !== "PIX" || !Number.isFinite(transfer.value)) {
      return response({ error: "Dados da transferência incompletos ou modalidade inválida." }, 422);
    }

    // Never correlate by externalReference alone: it is stable across retries by design.
    // A webhook arriving before the create response is attached is retried by Asaas.
    const attempt = await authPrisma.couponPayoutTransferAttempt.findUnique({
      where: { providerTransferId: transferId },
      include: {
        payout: {
          include: {
            store: { select: { name: true } },
            coupon: { select: { status: true, publicCode: true, purchaseAmountCents: true, batch: { select: { sequenceNumber: true } } } },
          },
        },
      },
    });
    if (!attempt || attempt.externalReference !== externalReference) {
      return response({ error: "Tentativa de transferência ainda não vinculada ou não localizada." }, 503);
    }
    const payout = attempt.payout;
    if (Math.round((transfer.value ?? 0) * 100) !== attempt.amountCents
      || attempt.amountCents !== payout.amountCents) {
      return response({ error: "O valor da transferência diverge do prêmio registrado." }, 409);
    }

    const status = transfer.status?.toUpperCase();
    // Internal polling uses a random wake-up ID; normalize it to transfer + canonical state
    // so repeated polls are idempotent while later provider-state changes remain processable.
    const eventId = notificationId.startsWith("platform_poll_")
      ? `platform_poll_${transferId}_${status ?? "UNKNOWN"}`
      : notificationId;
    if (status === "DONE") {
      if (!attempt.pixKeyCiphertext || !attempt.pixKeyType || !transfer.bankAccount?.pixAddressKey) {
        return response({ error: "Não foi possível validar o destino Pix da transferência." }, 409);
      }
      const savedKey = decryptStorePixKey(attempt.pixKeyCiphertext);
      const expectedKey = normalizePixKeyForComparison(savedKey, attempt.pixKeyType as PixKeyType);
      const actualKey = normalizePixKeyForComparison(
        transfer.bankAccount.pixAddressKey,
        attempt.pixKeyType as PixKeyType,
      );
      if (expectedKey !== actualKey) return response({ error: "A chave de destino diverge do registro interno." }, 409);
    }

    const payloadDigest = createHash("sha256").update(raw).digest("hex");
    const outcome = await authPrisma.$transaction(async (tx) => {
      const prior = await tx.providerWebhookEvent.findUnique({
        where: { provider_providerEventId: { provider: "ASAAS", providerEventId: eventId } },
        select: { processedAt: true },
      });
      if (prior?.processedAt) return "DUPLICATE";

      await tx.providerWebhookEvent.upsert({
        where: { provider_providerEventId: { provider: "ASAAS", providerEventId: eventId } },
        create: {
          provider: "ASAAS", providerEventId: eventId,
          eventType: status ?? notificationEvent, payloadDigest,
        },
        update: { eventType: status ?? notificationEvent, payloadDigest, processingError: null },
      });

      const currentAttempt = await tx.couponPayoutTransferAttempt.findUnique({
        where: { id: attempt.id },
        select: { status: true, attemptNumber: true, payoutId: true },
      });
      const currentPayout = await tx.couponPayout.findUnique({
        where: { id: payout.id }, select: { status: true },
      });
      if (!currentAttempt || !currentPayout) throw new Error("COUPON_PAYOUT_NOT_FOUND");
      if (currentPayout.status === "PAID" || currentAttempt.status === "PAID") {
        await tx.providerWebhookEvent.update({
          where: { provider_providerEventId: { provider: "ASAAS", providerEventId: eventId } },
          data: { processedAt: new Date(), processingError: null },
        });
        return "ALREADY_PAID";
      }

      const latestAttempt = await tx.couponPayoutTransferAttempt.findFirst({
        where: { payoutId: payout.id },
        orderBy: { attemptNumber: "desc" },
        select: { id: true, attemptNumber: true },
      });
      const isLatestAttempt = latestAttempt?.id === attempt.id;

      if (status === "DONE") {
        const expectedCouponStatus = payout.kind === "CUSTOMER_REDEMPTION" ? "WINNER" : "STORE_CLAIMABLE";
        const finalCouponStatus = payout.kind === "CUSTOMER_REDEMPTION" ? "REDEEMED" : "STORE_REDEEMED";
        const couponUpdate = await tx.coupon.updateMany({
          where: { id: payout.couponId, storeId: payout.storeId, status: expectedCouponStatus },
          data: payout.kind === "CUSTOMER_REDEMPTION"
            ? { status: "REDEEMED", redeemedAt: new Date() }
            : { status: "STORE_REDEEMED", storeClaimedAt: new Date(), storeClaimedById: payout.requestedById },
        });
        if (couponUpdate.count !== 1) {
          const current = await tx.coupon.findUnique({ where: { id: payout.couponId }, select: { status: true } });
          if (current?.status !== finalCouponStatus) throw new Error("COUPON_PAYOUT_STATE_CONFLICT");
        }
        await tx.couponPayoutTransferAttempt.update({
          where: { id: attempt.id },
          data: {
            status: "PAID", provider: "ASAAS", providerTransferId: transferId,
            providerStatus: status, providerReceiptUrl: transfer.transactionReceiptUrl ?? null,
            providerFailureReason: null, paidAt: new Date(),
          },
        });
        await tx.couponPayout.update({
          where: { id: payout.id },
          data: {
            status: "PAID", provider: "ASAAS", providerTransferId: transferId,
            providerStatus: status, providerReceiptUrl: transfer.transactionReceiptUrl ?? null,
            providerFailureReason: null, paidAt: new Date(),
          },
        });

        const receiptCode = "MVP-" + randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase();
        const confirmedAt = new Date();
        const receiptDescription = payout.kind === "STORE_EXPIRED_CLAIM"
          ? "Saque do prêmio não resgatado pelo consumidor no prazo de 30 dias, realizado pela loja."
          : payout.method === "GOODS"
            ? "Prêmio resgatado em mercadoria; o pagamento correspondente foi transferido à loja."
            : "Valor integral do prêmio transferido ao consumidor por Pix.";
        const receiptSnapshot = {
          version: 1,
          receiptCode,
          status: "PAID",
          storeName: payout.store.name,
          couponCode: payout.coupon.publicCode,
          purchaseAmountCents: payout.coupon.purchaseAmountCents,
          batchNumber: payout.coupon.batch.sequenceNumber,
          amountCents: attempt.amountCents,
          operationKind: payout.kind,
          method: payout.method,
          description: receiptDescription,
          destinationMasked: attempt.pixKeyMasked,
          provider: "ASAAS",
          providerTransferId: transferId,
          confirmedAt: confirmedAt.toISOString(),
          digitalOnly: payout.kind === "STORE_EXPIRED_CLAIM",
          attemptNumber: attempt.attemptNumber,
        };
        await tx.couponPayoutReceipt.upsert({
          where: { payoutId: payout.id },
          create: {
            payoutId: payout.id,
            storeId: payout.storeId,
            receiptCode,
            version: 1,
            snapshot: receiptSnapshot,
          },
          update: {},
        });
      } else if (status === "FAILED" || status === "CANCELLED") {
        await tx.couponPayoutTransferAttempt.update({
          where: { id: attempt.id },
          data: {
            status: "FAILED", provider: "ASAAS", providerTransferId: transferId,
            providerStatus: status, providerFailureReason: transfer.failReason ?? status,
          },
        });
        // An old attempt may report FAILED after a newer attempt has started.
        // It must never downgrade the aggregate payout state.
        if (isLatestAttempt) {
          await tx.couponPayout.update({
            where: { id: payout.id },
            data: {
              status: "FAILED", provider: "ASAAS", providerTransferId: transferId,
              providerStatus: status, providerFailureReason: transfer.failReason ?? status,
            },
          });
        }
      } else {
        await tx.couponPayoutTransferAttempt.update({
          where: { id: attempt.id },
          data: {
            status: "PROCESSING", provider: "ASAAS", providerTransferId: transferId,
            providerStatus: status ?? "PENDING",
          },
        });
        if (isLatestAttempt) {
          await tx.couponPayout.update({
            where: { id: payout.id },
            data: {
              status: "PROCESSING", provider: "ASAAS", providerTransferId: transferId,
              providerStatus: status ?? "PENDING",
            },
          });
        }
      }

      await tx.providerWebhookEvent.update({
        where: { provider_providerEventId: { provider: "ASAAS", providerEventId: eventId } },
        data: { processedAt: new Date(), processingError: null },
      });
      await tx.auditEvent.create({
        data: {
          action: status === "DONE" ? "COUPON_PAYOUT_CONFIRMED"
            : status === "FAILED" || status === "CANCELLED" ? "COUPON_PAYOUT_FAILED"
            : "COUPON_PAYOUT_STATUS_UPDATED",
          entityType: "CouponPayoutTransferAttempt", entityId: attempt.id,
          metadata: {
            payoutId: payout.id, couponId: payout.couponId, storeId: payout.storeId,
            requestedById: payout.requestedById, kind: payout.kind,
            amountCents: attempt.amountCents, provider: "ASAAS", transferId,
            providerStatus: status, attemptNumber: attempt.attemptNumber,
            staleAttempt: !isLatestAttempt,
          },
        },
      });
      return status === "DONE" ? "PAID" : status === "FAILED" || status === "CANCELLED" ? "FAILED" : "PROCESSING";
    }, { isolationLevel: "Serializable" });

    return response({ received: true, outcome }, 200);
  } catch {
    return response({ error: "Falha ao reconciliar transferência; o Asaas poderá reenviar." }, 503);
  }
}
