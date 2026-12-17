import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authPrisma } from "@/lib/auth/session";
import { decryptStorePixKey } from "@/lib/wallet/store-pix-key";
import { normalizePixKeyForComparison, type PixKeyType } from "@/lib/wallet/pix-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WithdrawalValidationPayload = {
  type?: string;
  transfer?: {
    id?: string;
    status?: string;
    value?: number;
    operationType?: string;
    bankAccount?: { pixAddressKey?: string | null } | null;
  };
};

function result(status: "APPROVED" | "REFUSED", refuseReason?: string, httpStatus = 200) {
  return NextResponse.json(
    refuseReason ? { status, refuseReason } : { status },
    { status: httpStatus, headers: { "Cache-Control": "no-store" } },
  );
}

function tokenMatches(received: string | null, expected: string) {
  if (!received) return false;
  const receivedBytes = Buffer.from(received, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  return receivedBytes.length === expectedBytes.length
    && timingSafeEqual(receivedBytes, expectedBytes);
}

/**
 * Asaas calls this endpoint before executing an outgoing API transfer.
 * Approve only a pending PIX transfer already created and attached to a
 * Meu Vale Pix payout attempt. Unknown or mismatched transfers are refused.
 */
export async function POST(request: NextRequest) {
  const expectedToken = process.env.ASAAS_PIX_WITHDRAWAL_SECURITY_TOKEN?.trim();
  if (!expectedToken || expectedToken.length < 32) {
    return result("REFUSED", "Validação de saques não configurada.", 503);
  }
  if (!tokenMatches(request.headers.get("asaas-access-token"), expectedToken)) {
    return result("REFUSED", "Autenticação inválida.", 401);
  }

  let payload: WithdrawalValidationPayload;
  try {
    payload = await request.json() as WithdrawalValidationPayload;
  } catch {
    return result("REFUSED", "Payload inválido.", 400);
  }

  const transferId = payload.transfer?.id?.trim();
  const transferStatus = payload.transfer?.status?.trim().toUpperCase();
  const amount = payload.transfer?.value;
  if (payload.type !== "TRANSFER" || !transferId || transferStatus !== "PENDING"
    || payload.transfer?.operationType?.toUpperCase() !== "PIX"
    || typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    return result("REFUSED", "Operação não reconhecida como transferência Pix pendente.", 200);
  }

  try {
    const attempt = await authPrisma.couponPayoutTransferAttempt.findUnique({
      where: { providerTransferId: transferId },
      include: {
        payout: {
          select: {
            id: true,
            status: true,
            amountCents: true,
            provider: true,
          },
        },
      },
    });

    if (!attempt || attempt.provider !== "ASAAS" || attempt.payout.provider !== "ASAAS"
      || attempt.status !== "PROCESSING" || attempt.payout.status !== "PROCESSING"
      || attempt.amountCents !== attempt.payout.amountCents
      || Math.round(amount * 100) !== attempt.amountCents) {
      return result("REFUSED", "Transferência não localizada ou divergente do prêmio registrado.");
    }

    // If Asaas supplies the destination Pix key in the validation payload,
    // compare it with the encrypted key saved before the transfer was created.
    // The transfer ID is always required and must already belong to this attempt.
    const receivedPixKey = payload.transfer.bankAccount?.pixAddressKey?.trim();
    if (receivedPixKey) {
      if (!attempt.pixKeyCiphertext || !attempt.pixKeyType) {
        return result("REFUSED", "Chave Pix de destino não encontrada no registro interno.");
      }
      const savedPixKey = decryptStorePixKey(attempt.pixKeyCiphertext);
      const keyType = attempt.pixKeyType as PixKeyType;
      if (normalizePixKeyForComparison(receivedPixKey, keyType)
        !== normalizePixKeyForComparison(savedPixKey, keyType)) {
        return result("REFUSED", "Chave Pix de destino divergente do registro interno.");
      }
    }

    const authorization = await authPrisma.$transaction(async (tx) => {
      const current = await tx.couponPayoutTransferAttempt.findUnique({
        where: { id: attempt.id },
        select: { status: true, authorizedAt: true, providerTransferId: true, payoutId: true },
      });
      const payout = await tx.couponPayout.findUnique({
        where: { id: attempt.payoutId },
        select: { status: true },
      });
      if (!current || !payout || current.providerTransferId !== transferId
        || current.status !== "PROCESSING" || payout.status !== "PROCESSING") {
        return "REFUSED" as const;
      }

      if (!current.authorizedAt) {
        await tx.couponPayoutTransferAttempt.update({
          where: { id: attempt.id },
          data: {
            authorizedAt: new Date(),
            authorizationReason: "Aprovado automaticamente após validação do ID, valor e destino registrado.",
          },
        });
        await tx.auditEvent.create({
          data: {
            action: "COUPON_PAYOUT_PROVIDER_AUTHORIZED",
            entityType: "CouponPayoutTransferAttempt",
            entityId: attempt.id,
            metadata: {
              payoutId: attempt.payoutId,
              transferId,
              amountCents: attempt.amountCents,
              provider: "ASAAS",
              authorization: "APPROVED",
            },
          },
        });
      }
      return "APPROVED" as const;
    }, { isolationLevel: "Serializable" });

    return authorization === "APPROVED"
      ? result("APPROVED")
      : result("REFUSED", "A tentativa não está mais em estado autorizável.");
  } catch {
    // Fail closed: Asaas must not execute a transfer that the application
    // could not validate. The provider may retry according to its policy.
    return result("REFUSED", "Não foi possível validar a transferência.");
  }
}
