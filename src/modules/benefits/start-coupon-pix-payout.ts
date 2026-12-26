import "server-only";
import { createHash } from "node:crypto";
import { authPrisma } from "@/lib/auth/session";
import { decryptStorePixKey, encryptStorePixKey } from "@/lib/wallet/store-pix-key";
import { maskPixKey, normalizePixKeyForComparison, parsePixKeyInput } from "@/lib/wallet/pix-key";
import { createAsaasPixTransfer, getAsaasTransfer } from "@/modules/payments/asaas";

type PayoutKind = "CUSTOMER_REDEMPTION" | "STORE_EXPIRED_CLAIM";
type PayoutMethod = "GOODS" | "PIX";
type PixKeyType = "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";


async function withSerializableRetry<T>(operation: () => Promise<T>): Promise<T> {
  // Heavy concurrent redemption bursts can produce transient PostgreSQL SSI conflicts.
  // Retry only the reservation transaction; the provider call remains strictly outside it.
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
      const message = error instanceof Error ? error.message : String(error);
      const retryable = code === "P2034" || /TransactionWriteConflict|could not serialize access|serialization failure/i.test(message);
      if (!retryable || attempt === 7) throw error;
      const backoffMs = Math.min(25 * 2 ** attempt, 400);
      const delayMs = backoffMs + Math.floor(Math.random() * 50);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error("COUPON_PAYOUT_RESERVATION_RETRY_EXHAUSTED");
}

function payoutReference(couponId: string) {
  const digest = createHash("sha256").update("coupon-payout:" + couponId).digest("hex");
  return "meu-vale-pix-coupon-payout-" + digest;
}

/**
 * Reserves exactly one payout for a coupon before calling Asaas.
 * CUSTOMER_REDEMPTION/GOODS transfers to the validated issuing-store key;
 * CUSTOMER_REDEMPTION/PIX transfers to the customer's supplied key;
 * STORE_EXPIRED_CLAIM is initiated only by the store administrator from the store area after 30 days.
 * Ambiguous provider outcomes remain PROCESSING for the independent reconciler.
 */
export async function startCouponPixPayout(input: {
  couponId: string;
  storeId: string;
  actorId?: string;
  publicCustomerRequest?: boolean;
  publicCode?: string;
  kind: PayoutKind;
  method?: PayoutMethod;
  customerPix?: { pixKey: string; pixKeyType: string };
}) {
  const method: PayoutMethod = input.kind === "STORE_EXPIRED_CLAIM"
    ? "PIX"
    : input.method ?? (input.customerPix ? "PIX" : "GOODS");

  if (input.publicCustomerRequest && (input.kind !== "CUSTOMER_REDEMPTION" || method !== "PIX" || !input.customerPix || !input.publicCode || input.actorId)) {
    throw new Error("COUPON_PUBLIC_REDEMPTION_INPUT_INVALID");
  }
  if (input.kind === "STORE_EXPIRED_CLAIM" && (input.customerPix || input.method === "GOODS")) {
    throw new Error("COUPON_PAYOUT_METHOD_INVALID");
  }
  if (input.kind === "CUSTOMER_REDEMPTION" && method === "PIX" && !input.customerPix) {
    throw new Error("COUPON_CUSTOMER_PIX_KEY_INVALID");
  }
  if (input.kind === "CUSTOMER_REDEMPTION" && method === "GOODS" && input.customerPix) {
    throw new Error("COUPON_PAYOUT_METHOD_INVALID");
  }

  // A previous payout may be requested again only after the exact previous
  // Asaas transfer is canonically confirmed FAILED/CANCELLED. A timeout,
  // missing ID, or ambiguous provider state never releases the prize.
  const existingPayout = await authPrisma.couponPayout.findUnique({
    where: { couponId: input.couponId },
    include: { transferAttempts: { orderBy: { attemptNumber: "desc" }, take: 1 } },
  });
  let terminalPreviousAttemptId: string | null = null;
  if (existingPayout) {
    const previous = existingPayout.transferAttempts[0];
    const providerConfirmedNoTransfer = Boolean(previous
      && existingPayout.status === "FAILED"
      && previous.status === "FAILED"
      && !previous.providerTransferId
      && ["REJECTED", "NOT_CREATED_CONFIRMED"].includes(previous.providerStatus ?? "")
      && ["REJECTED", "NOT_CREATED_CONFIRMED"].includes(existingPayout.providerStatus ?? ""));
    // A retry is permitted only for the same payout purpose after the latest
    // attempt is durably FAILED and its exact provider outcome is canonical.
    // This includes a store-owned abandoned prize: it remains tied to the
    // origin store and can never be converted into a customer payout (or vice versa).
    if (input.kind !== existingPayout.kind
      || existingPayout.method !== method
      || !["CUSTOMER_REDEMPTION", "STORE_EXPIRED_CLAIM"].includes(input.kind)
      || existingPayout.status !== "FAILED" || previous?.status !== "FAILED"
      || !previous.pixKeyCiphertext || !previous.pixKeyType) {
      throw new Error("COUPON_PAYOUT_ALREADY_EXISTS");
    }
    if (providerConfirmedNoTransfer) {
      // The provider explicitly rejected the create request, or two independent
      // API lookups confirmed no transfer exists. There is no prior transfer ID.
      terminalPreviousAttemptId = previous.id;
    } else {
      if (!previous.providerTransferId) throw new Error("COUPON_PAYOUT_ALREADY_EXISTS");
      const canonical = await getAsaasTransfer(previous.providerTransferId);
      if (canonical.id !== previous.providerTransferId
        || canonical.externalReference !== existingPayout.externalReference
        || canonical.operationType !== "PIX"
        || Math.round((canonical.value ?? 0) * 100) !== previous.amountCents
        || !["FAILED", "CANCELLED"].includes(canonical.status?.toUpperCase() ?? "")) {
        throw new Error("COUPON_PAYOUT_PREVIOUS_TRANSFER_NOT_TERMINAL");
      }
      if (!canonical.bankAccount?.pixAddressKey) {
        throw new Error("COUPON_PAYOUT_PREVIOUS_TRANSFER_DESTINATION_UNAVAILABLE");
      }
      const previousExpectedKey = normalizePixKeyForComparison(
        decryptStorePixKey(previous.pixKeyCiphertext), previous.pixKeyType as PixKeyType,
      );
      const previousActualKey = normalizePixKeyForComparison(
        canonical.bankAccount.pixAddressKey, previous.pixKeyType as PixKeyType,
      );
      if (previousExpectedKey !== previousActualKey) {
        throw new Error("COUPON_PAYOUT_PREVIOUS_TRANSFER_DESTINATION_MISMATCH");
      }
      terminalPreviousAttemptId = previous.id;
    }
  }

  const reserved = await withSerializableRetry(() => authPrisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "id" = ${input.couponId} FOR UPDATE`;

    const actor = input.actorId ? await tx.user.findUnique({
      where: { id: input.actorId },
      select: { id: true, role: true, status: true, storeId: true, administeredStore: { select: { id: true } } },
    }) : null;
    const roleAllowed = input.publicCustomerRequest
      ? input.kind === "CUSTOMER_REDEMPTION" && method === "PIX"
      : input.kind === "STORE_EXPIRED_CLAIM"
        ? actor?.role === "STORE_ADMIN" && actor.administeredStore?.id === input.storeId
        : actor?.role === "CASHIER" && actor.storeId === input.storeId;
    if ((!input.publicCustomerRequest && (!actor || actor.status !== "ACTIVE" || !roleAllowed))
      || (input.publicCustomerRequest && !roleAllowed)) {
      throw new Error("COUPON_PAYOUT_ACTOR_FORBIDDEN");
    }

    const coupon = await tx.coupon.findUnique({
      where: { id: input.couponId },
      select: {
        id: true, publicCode: true, storeId: true, purchaseAmountCents: true, prizeModality: true, status: true,
        customerRedemptionDeadline: true,
        batch: { select: { prizePerWinnerCents: true, prizeRuleVersion: true } },
      },
    });
    if (!coupon || coupon.storeId !== input.storeId || (input.publicCustomerRequest && coupon.publicCode !== input.publicCode)) throw new Error("COUPON_PAYOUT_NOT_FOUND");
    if (coupon.prizeModality === "GOODS") throw new Error("COUPON_GOODS_REDEMPTION_REQUIRES_DELIVERY_CONFIRMATION");
    if (coupon.prizeModality !== "PIX" && input.kind === "CUSTOMER_REDEMPTION") throw new Error("COUPON_PRIZE_MODALITY_INVALID");
    if (input.publicCustomerRequest && (!coupon.batch.prizePerWinnerCents || coupon.batch.prizePerWinnerCents < 1)) {
      throw new Error("COUPON_CUSTOMER_PRIZE_AMOUNT_UNAVAILABLE");
    }
    const now = new Date();
    if (input.kind === "CUSTOMER_REDEMPTION") {
      if (coupon.status !== "WINNER" || !coupon.customerRedemptionDeadline
        || coupon.customerRedemptionDeadline <= now) {
        throw new Error("COUPON_CUSTOMER_REDEMPTION_NOT_AVAILABLE");
      }
    } else if (coupon.status !== "STORE_CLAIMABLE"
      || (coupon.batch.prizeRuleVersion !== 3 && coupon.batch.prizeRuleVersion !== 4)
      || !coupon.batch.prizePerWinnerCents || coupon.batch.prizePerWinnerCents < 1
      || !coupon.customerRedemptionDeadline || coupon.customerRedemptionDeadline > now) {
      throw new Error("COUPON_STORE_CLAIM_NOT_AVAILABLE");
    }

    // Goods redemption settles the coupon's purchase value to the issuing store.
    // PIX redemptions and expired store claims pay the prize snapshot per winner.
    const payoutAmountCents = input.kind === "CUSTOMER_REDEMPTION" && method === "GOODS"
      ? coupon.purchaseAmountCents
      : coupon.batch.prizePerWinnerCents ?? coupon.purchaseAmountCents;

    let pixKey: string;
    let pixKeyType: PixKeyType;
    let destinationMasked: string;
    if (input.kind === "STORE_EXPIRED_CLAIM"
      || (input.kind === "CUSTOMER_REDEMPTION" && method === "GOODS")) {
      const saved = await tx.storePixKey.findUnique({ where: { storeId: input.storeId } });
      if (!saved || !saved.validatedAt) throw new Error("STORE_PIX_KEY_NOT_VALIDATED");
      pixKey = decryptStorePixKey(saved.keyCiphertext);
      pixKeyType = saved.keyType as PixKeyType;
      destinationMasked = saved.keyMasked;
    } else {
      const parsed = parsePixKeyInput(input.customerPix);
      if (!parsed) throw new Error("COUPON_CUSTOMER_PIX_KEY_INVALID");
      pixKey = parsed.pixKey;
      pixKeyType = parsed.pixKeyType;
      destinationMasked = maskPixKey(pixKey);
    }

    const externalReference = payoutReference(coupon.id);
    const currentPayout = await tx.couponPayout.findUnique({
      where: { couponId: coupon.id },
      include: { transferAttempts: { orderBy: { attemptNumber: "desc" }, take: 1 } },
    });

    let payout: NonNullable<typeof currentPayout>;
    let attemptNumber = 1;
    if (currentPayout) {
      const previous = currentPayout.transferAttempts[0];
      const providerConfirmedNoTransfer = Boolean(previous
        && !previous.providerTransferId
        && ["REJECTED", "NOT_CREATED_CONFIRMED"].includes(previous.providerStatus ?? "")
        && ["REJECTED", "NOT_CREATED_CONFIRMED"].includes(currentPayout.providerStatus ?? ""));
      if (!terminalPreviousAttemptId || currentPayout.status !== "FAILED"
        || !previous || previous.id !== terminalPreviousAttemptId
        || previous.status !== "FAILED"
        || (!previous.providerTransferId && !providerConfirmedNoTransfer)) {
        throw new Error("COUPON_PAYOUT_ALREADY_EXISTS");
      }
      attemptNumber = previous.attemptNumber + 1;
      payout = await tx.couponPayout.update({
        where: { id: currentPayout.id },
        data: {
          requestedById: actor?.id ?? null,
          method,
          status: "PROCESSING",
          providerTransferId: null,
          providerStatus: "RETRY_REQUESTED",
          providerReceiptUrl: null,
          providerFailureReason: null,
          pixKeyCiphertext: encryptStorePixKey(pixKey),
          pixKeyMasked: destinationMasked,
          pixKeyType,
          requestedAt: now,
        },
        include: { transferAttempts: { orderBy: { attemptNumber: "desc" }, take: 1 } },
      });
    } else {
      payout = await tx.couponPayout.create({
        data: {
          couponId: coupon.id,
          storeId: coupon.storeId,
          requestedById: actor?.id ?? null,
          kind: input.kind,
          method,
          status: "PROCESSING",
          amountCents: payoutAmountCents,
          idempotencyKey: "coupon-payout:" + coupon.id,
          externalReference,
          provider: "ASAAS",
          pixKeyCiphertext: encryptStorePixKey(pixKey),
          pixKeyMasked: destinationMasked,
          pixKeyType,
          requestedAt: now,
        },
        include: { transferAttempts: { orderBy: { attemptNumber: "desc" }, take: 1 } },
      });
    }

    const attempt = await tx.couponPayoutTransferAttempt.create({
      data: {
        payoutId: payout.id,
        attemptNumber,
        idempotencyKey: "coupon-payout-attempt:" + payout.id + ":" + attemptNumber,
        externalReference: payout.externalReference,
        provider: "ASAAS",
        status: "PROCESSING",
        amountCents: payout.amountCents,
        pixKeyCiphertext: payout.pixKeyCiphertext,
        pixKeyMasked: destinationMasked,
        pixKeyType,
        requestedAt: now,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: actor?.id ?? null,
        action: attemptNumber > 1 ? "COUPON_PAYOUT_RETRY_REQUESTED" : "COUPON_PAYOUT_REQUESTED",
        entityType: "CouponPayout",
        entityId: payout.id,
        metadata: {
          couponId: coupon.id,
          storeId: coupon.storeId,
          originStoreId: coupon.storeId,
          kind: input.kind,
          method,
          amountCents: payoutAmountCents,
          destinationMasked,
          provider: "ASAAS",
          attemptNumber,
          previousAttemptId: terminalPreviousAttemptId,
        },
      },
    });
    return { payout, attempt, pixKey, pixKeyType };
  }, { isolationLevel: "Serializable", maxWait: 15_000, timeout: 30_000 }));

  let transfer: Awaited<ReturnType<typeof createAsaasPixTransfer>>;
  try {
    transfer = await createAsaasPixTransfer({
      amountCents: reserved.payout.amountCents,
      pixKey: reserved.pixKey,
      pixKeyType: reserved.pixKeyType,
      externalReference: reserved.payout.externalReference,
      description: "MEU VALE PIX - prêmio de cupom",
    });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
    const providerCode = error && typeof error === "object" && "providerCode" in error
      && typeof (error as { providerCode?: unknown }).providerCode === "string"
      ? (error as { providerCode: string }).providerCode
      : "";
    const providerMessage = error && typeof error === "object" && "providerMessage" in error
      && typeof (error as { providerMessage?: unknown }).providerMessage === "string"
      ? (error as { providerMessage: string }).providerMessage.slice(0, 500)
      : "";
    // Asaas uses invalid_action for definitive business refusals such as
    // insufficient balance. Other ordinary 4xx validation/business responses
    // are also definitive; timeouts, throttling, conflicts and 5xx stay
    // ambiguous and reserved for API reconciliation.
    const definitiveRejection = providerCode === "invalid_action"
      || (status >= 400 && status < 500 && ![408, 409, 425, 429].includes(status));
    if (definitiveRejection) {
      const reason = providerMessage || ("Asaas recusou a transferência (HTTP " + status + ").");
      try {
        // Persist the provider's definitive rejection on the attempt first.
        // If the aggregate payout update or audit write fails afterwards, the
        // refresh endpoint can safely repair PROCESSING -> FAILED from this
        // durable REJECTED attempt, without querying or waiting for a webhook.
        const attemptUpdated = await authPrisma.couponPayoutTransferAttempt.updateMany({
          where: { id: reserved.attempt.id, status: "PROCESSING", providerTransferId: null },
          data: { status: "FAILED", providerStatus: "REJECTED", providerFailureReason: reason },
        });
        if (attemptUpdated.count !== 1) {
          throw new Error("COUPON_PAYOUT_REJECTION_STATE_CONFLICT");
        }

        await authPrisma.$transaction(async (tx) => {
          const payoutUpdated = await tx.couponPayout.updateMany({
            where: { id: reserved.payout.id, status: "PROCESSING", providerTransferId: null },
            data: { status: "FAILED", providerStatus: "REJECTED", providerFailureReason: reason },
          });
          if (payoutUpdated.count !== 1) {
            const current = await tx.couponPayout.findUnique({
              where: { id: reserved.payout.id },
              select: { status: true, providerStatus: true, providerTransferId: true },
            });
            const alreadyRejected = current?.status === "FAILED"
              && current.providerStatus === "REJECTED"
              && !current.providerTransferId;
            if (!alreadyRejected) throw new Error("COUPON_PAYOUT_REJECTION_STATE_CONFLICT");
          }
          await tx.auditEvent.create({
            data: {
              action: "COUPON_PAYOUT_PROVIDER_REJECTED",
              entityType: "CouponPayoutTransferAttempt",
              entityId: reserved.attempt.id,
              metadata: {
                payoutId: reserved.payout.id,
                attemptNumber: reserved.attempt.attemptNumber,
                provider: "ASAAS",
                httpStatus: status,
                providerCode: providerCode || null,
                reason,
                transferCreated: false,
              },
            },
          });
        }, { isolationLevel: "Serializable" });
        throw new Error("COUPON_PAYOUT_PROVIDER_REJECTED");
      } catch (persistError) {
        if (persistError instanceof Error && persistError.message === "COUPON_PAYOUT_PROVIDER_REJECTED") {
          throw persistError;
        }
        // The attempt already records REJECTED. Preserve the original provider
        // error; the next explicit refresh repairs the aggregate payout state.
      }
    }
    throw error;
  }

  // A fast provider webhook may confirm the transfer before this POST returns.
  // Never let this late response downgrade a payout already marked PAID or FAILED.
  await authPrisma.$transaction(async (tx) => {
    const attemptAttached = await tx.couponPayoutTransferAttempt.updateMany({
      where: { id: reserved.attempt.id, providerTransferId: null, status: "PROCESSING" },
      data: { providerTransferId: transfer.id, providerStatus: transfer.status ?? "PENDING" },
    });
    if (attemptAttached.count === 1) {
      await tx.couponPayout.updateMany({
        where: { id: reserved.payout.id, status: { in: ["PROCESSING", "UNKNOWN"] } },
        data: {
          providerTransferId: transfer.id,
          providerStatus: transfer.status ?? "PENDING",
          status: "PROCESSING",
        },
      });
    }
  });
  return authPrisma.couponPayout.findUniqueOrThrow({ where: { id: reserved.payout.id } });
}
