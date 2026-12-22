import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { authPrisma } from "@/lib/auth/session";
import { releasePaidStoreBillingCounter } from "@/modules/benefits/release-paid-store-billing-counter";

export type CanonicalPixPayment = {
  id: string;
  status: string;
  billingType: "PIX";
  value: number;
  externalReference: string;
  qrCodeId?: string | null;
};

export async function reconcileStoreBillingPayment(input: {
  provider: string;
  providerEventId: string;
  eventType: string;
  rawPayload: string;
  payment: CanonicalPixPayment;
}) {
  const provider = input.provider.trim().toUpperCase();
  const eventId = input.providerEventId.trim();
  const payment = input.payment;
  if (!provider || !eventId || !input.eventType.trim() || !payment.id.trim()
    || !payment.externalReference.trim() || payment.billingType !== "PIX"
    || !Number.isFinite(payment.value) || payment.value <= 0
    || !["RECEIVED", "CONFIRMED", "PAID"].includes(payment.status.toUpperCase())) {
    throw new Error("STORE_BILLING_PROVIDER_PAYMENT_INVALID");
  }
  const paidCents = Math.round(payment.value * 100);
  if (!Number.isSafeInteger(paidCents) || paidCents <= 0) {
    throw new Error("STORE_BILLING_PROVIDER_AMOUNT_INVALID");
  }
  const payloadDigest = createHash("sha256").update(input.rawPayload).digest("hex");

  return authPrisma.$transaction(async (tx) => {
    const billing = await tx.storeBilling.findUnique({
      where: { externalReference: payment.externalReference },
      select: {
        id: true, amountCents: true, status: true,
        provider: true, providerPaymentId: true, providerQrCodeId: true,
      },
    });
    if (!billing) throw new Error("STORE_BILLING_NOT_FOUND");
    if (billing.amountCents !== paidCents) throw new Error("STORE_BILLING_AMOUNT_MISMATCH");
    if (billing.provider && billing.provider !== provider) {
      throw new Error("STORE_BILLING_PROVIDER_MISMATCH");
    }
    if (billing.providerQrCodeId && billing.providerQrCodeId !== payment.qrCodeId) {
      throw new Error("STORE_BILLING_QR_CODE_MISMATCH");
    }
    if (billing.providerPaymentId && billing.providerPaymentId !== payment.id) {
      throw new Error("STORE_BILLING_PAYMENT_ID_MISMATCH");
    }

    const existing = await tx.providerWebhookEvent.findUnique({
      where: { provider_providerEventId: { provider, providerEventId: eventId } },
      select: { processedAt: true },
    });
    if (existing?.processedAt) return "DUPLICATE" as const;

    await tx.providerWebhookEvent.upsert({
      where: { provider_providerEventId: { provider, providerEventId: eventId } },
      create: {
        provider, providerEventId: eventId, eventType: input.eventType,
        payloadDigest,
      },
      update: { eventType: input.eventType, payloadDigest, processingError: null },
    });

    if (billing.status === "PAID") {
      await tx.providerWebhookEvent.update({
        where: { provider_providerEventId: { provider, providerEventId: eventId } },
        data: { processedAt: new Date(), processingError: null },
      });
      return "ALREADY_PAID" as const;
    }

    const changed = await tx.storeBilling.updateMany({
      where: { id: billing.id, status: { not: "PAID" } },
      data: {
        status: "PAID", provider, providerPaymentId: payment.id,
        lastProviderStatus: payment.status, paidAt: new Date(),
        pixCopyPaste: null, pixQrCodeBase64: null,
      },
    });
    if (changed.count !== 1) throw new Error("STORE_BILLING_STATE_CONFLICT");

    await releasePaidStoreBillingCounter(tx, billing.id);
    await tx.providerWebhookEvent.update({
      where: { provider_providerEventId: { provider, providerEventId: eventId } },
      data: { processedAt: new Date(), processingError: null },
    });
    return "BILLING_PAID" as const;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
