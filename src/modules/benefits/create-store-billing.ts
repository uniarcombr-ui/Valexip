import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { authPrisma } from "@/lib/auth/session";
import { getPixProvider } from "@/modules/payments/provider";
import { canRetryStoreBillingQr } from "@/modules/benefits/store-billing-recovery";

const QR_CREATE_IN_PROGRESS = "QR_CREATE_ATTEMPT";

function referenceFor(storeId: string, cycleKey: string) {
  const digest = createHash("sha256").update(storeId + ":" + cycleKey).digest("hex");
  return "meu-vale-pix-store-billing-" + digest;
}

/**
 * Creates or safely recovers the open charge for a store.
 * Coupon membership is frozen before contacting Asaas; later coupons belong
 * to a later charge. A pending charge is returned instead of duplicated.
 */
export async function createStoreBillingPixCharge(input: { storeId: string; dueAt?: Date }) {
  if (!input.storeId.trim()) throw new Error("STORE_BILLING_INPUT_INVALID");
  const provider = getPixProvider();
  if (input.dueAt && Number.isNaN(input.dueAt.getTime())) throw new Error("STORE_BILLING_DUE_DATE_INVALID");

  const reservation = await authPrisma.$transaction(async (tx) => {
    // Serialize billing creation/recovery with coupon issuance for this store.
    await tx.$queryRaw`SELECT "id" FROM "Store" WHERE "id" = ${input.storeId} FOR UPDATE`;
    const store = await tx.store.findUnique({
      where: { id: input.storeId },
      select: { id: true, status: true },
    });
    if (!store || store.status !== "ACTIVE") throw new Error("STORE_BILLING_STORE_INACTIVE");

    const open = await tx.storeBilling.findFirst({
      where: { storeId: store.id, status: { in: ["PROCESSING", "PENDING"] } },
      orderBy: { createdAt: "desc" },
    });

    if (open) {
      if (open.providerQrCodeId && open.pixCopyPaste && open.pixQrCodeBase64) {
        return { billing: open, shouldCreateQr: false };
      }
      if (open.provider !== provider.name) throw new Error("STORE_BILLING_PROVIDER_MISMATCH");
      if (!canRetryStoreBillingQr({
        status: open.status,
        lastProviderStatus: open.lastProviderStatus,
        updatedAt: open.updatedAt,
      })) {
        throw new Error("STORE_BILLING_PROVIDER_REQUEST_UNCERTAIN");
      }
      const claimed = await tx.storeBilling.update({
        where: { id: open.id },
        data: { lastProviderStatus: QR_CREATE_IN_PROGRESS },
      });
      return { billing: claimed, shouldCreateQr: true };
    }

    const coupons = await tx.coupon.findMany({
      where: {
        storeId: store.id,
        platformFeeCents: { gt: 0 },
        billingLinks: { none: {} },
      },
      select: { id: true, platformFeeCents: true },
      orderBy: [{ issuedAt: "asc" }, { id: "asc" }],
    });
    if (coupons.length === 0) throw new Error("STORE_BILLING_NO_UNBILLED_COUPONS");

    const amountCents = coupons.reduce((sum, coupon) => sum + coupon.platformFeeCents, 0);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 2_147_483_647) {
      throw new Error("STORE_BILLING_AMOUNT_INVALID");
    }

    const previous = await tx.storeBilling.findFirst({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
      select: { periodKey: true },
    });
    const previousSequence = Number(previous?.periodKey.match(/^CYCLE-(\d+)$/)?.[1] ?? 0);
    const periodKey = "CYCLE-" + String(previousSequence + 1).padStart(8, "0");
    const externalReference = referenceFor(store.id, periodKey);
    const billing = await tx.storeBilling.create({
      data: {
        storeId: store.id,
        periodKey,
        amountCents,
        provider: provider.name,
        status: "PROCESSING",
        lastProviderStatus: QR_CREATE_IN_PROGRESS,
        idempotencyKey: "store-billing:" + externalReference,
        externalReference,
        dueAt: input.dueAt,
        couponLinks: { create: coupons.map((coupon) => ({ couponId: coupon.id })) },
      },
    });
    return { billing, shouldCreateQr: true };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 15_000, timeout: 30_000 });

  if (!reservation.shouldCreateQr) return reservation.billing;

  try {
    const qr = await provider.createCharge({
      amountCents: reservation.billing.amountCents,
      externalReference: reservation.billing.externalReference,
      description: "MEU VALE PIX - cobrança da loja",
    });

    return await authPrisma.storeBilling.update({
      where: { id: reservation.billing.id },
      data: {
        provider: provider.name,
        providerQrCodeId: qr.id,
        pixCopyPaste: qr.payload,
        pixQrCodeBase64: qr.encodedImage,
        status: "PENDING",
        lastProviderStatus: "QR_CREATED",
      },
    });
  } catch (error) {
    const code = error instanceof Error && /^[A-Z0-9_:-]{1,100}$/.test(error.message)
      ? error.message
      : "UNEXPECTED_PROVIDER_ERROR";
    await authPrisma.storeBilling.update({
      where: { id: reservation.billing.id },
      data: { lastProviderStatus: "QR_CREATE_FAILED:" + code },
    }).catch((persistError) => {
      console.error("[store-billing] failed to persist QR creation failure", {
        billingId: reservation.billing.id,
        errorName: persistError instanceof Error ? persistError.name : "UnknownError",
      });
    });
    console.error("[store-billing] Pix provider QR creation failed", {
      billingId: reservation.billing.id,
      errorCode: code,
    });
    throw error;
  }
}
