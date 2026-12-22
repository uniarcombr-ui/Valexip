import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAsaasPayment } from "@/modules/payments/asaas";
import { reconcileStoreBillingPayment } from "@/modules/benefits/reconcile-store-billing-payment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

type AsaasPaymentWebhook = {
  id?: string;
  event?: string;
  payment?: { id?: string };
};

function response(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers });
}

function tokenMatches(received: string | null, expected: string) {
  if (!received) return false;
  const actual = Buffer.from(received);
  const configured = Buffer.from(expected);
  return actual.length === configured.length && timingSafeEqual(actual, configured);
}

/**
 * Asaas-specific ingress: authenticates and parses the provider notification,
 * then delegates all billing state changes to the provider-neutral reconciler.
 */
export async function POST(request: NextRequest) {
  const token = process.env.ASAAS_PIX_ENTRY_WEBHOOK_TOKEN?.trim();
  if (!token || token.length < 32) return response({ error: "Webhook não configurado." }, 503);
  if (!tokenMatches(request.headers.get("asaas-access-token"), token)) {
    return response({ error: "Autenticação inválida." }, 401);
  }

  let rawPayload: string;
  let body: AsaasPaymentWebhook;
  try {
    rawPayload = await request.text();
    body = JSON.parse(rawPayload) as AsaasPaymentWebhook;
  } catch {
    return response({ error: "Payload inválido." }, 400);
  }

  const eventId = body.id?.trim();
  const event = body.event?.trim().toUpperCase();
  const paymentId = body.payment?.id?.trim();
  if (!eventId || !event || !paymentId) {
    return response({ error: "Evento de pagamento incompleto." }, 400);
  }
  if (!["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"].includes(event)) {
    return response({ received: true, ignored: true }, 200);
  }

  try {
    const payment = await getAsaasPayment(paymentId);
    if (payment.id !== paymentId || payment.billingType !== "PIX") {
      return response({ error: "O pagamento consultado não é uma cobrança Pix válida." }, 422);
    }
    if (!["RECEIVED", "CONFIRMED"].includes(payment.status ?? "")) {
      return response({ error: "O Asaas ainda não confirmou o recebimento." }, 503);
    }
    if (!payment.externalReference || !Number.isFinite(payment.value)) {
      return response({ error: "Dados canônicos incompletos no Asaas." }, 422);
    }

    const outcome = await reconcileStoreBillingPayment({
      provider: "ASAAS",
      providerEventId: eventId,
      eventType: event,
      rawPayload,
      payment: {
        id: payment.id,
        status: payment.status ?? "",
        billingType: "PIX",
        value: payment.value ?? 0,
        externalReference: payment.externalReference,
        qrCodeId: payment.pixQrCodeId,
      },
    });
    return response({ received: true, outcome }, 200);
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNEXPECTED_ERROR";
    if (code === "STORE_BILLING_AMOUNT_MISMATCH") {
      return response({ error: "O valor recebido não corresponde à cobrança registrada." }, 422);
    }
    if (code === "STORE_BILLING_PROVIDER_MISMATCH" || code === "STORE_BILLING_PAYMENT_ID_MISMATCH" || code === "STORE_BILLING_QR_CODE_MISMATCH") {
      return response({ error: "O pagamento não corresponde à operadora ou à cobrança registrada." }, 409);
    }
    if (code === "STORE_BILLING_PROVIDER_PAYMENT_INVALID" || code === "STORE_BILLING_PROVIDER_AMOUNT_INVALID") {
      return response({ error: "Dados canônicos inválidos para confirmar o pagamento." }, 422);
    }
    return response({ error: "Falha ao reconciliar cobrança da loja; o provedor poderá reenviar." }, 503);
  }
}
