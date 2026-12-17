import { NextRequest, NextResponse } from "next/server";

const retiredNumericPrefixes = [
  "/api/player",
  "/api/public/receipt-verification",
  "/api/internal/mercadopago",
  "/api/payments/mercadopago",
  "/api/cashier/purchases",
  "/api/cashier/prizes",
  "/api/cashier/rounds",
  "/api/cashier/settlements",
  "/api/cashier/summary",
  "/api/admin/cashiers",
  "/api/admin/payment-requests",
  "/api/admin/prize-credit-reconciliation",
  "/api/admin/prize-payment-requests",
  "/api/admin/prize-rules",
  "/api/admin/prizes",
  "/api/admin/rounds",
  "/api/admin/withdrawals",
  "/api/admin/test-wallet-credit",
  "/api/purchases",
  "/api/print-jobs",
  "/api/public/ticket-check",
];

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname.replace(/\/+$/, "") || "/";
  const retired = retiredNumericPrefixes.some((prefix) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (retired) {
    return NextResponse.json(
      { error: "Esta funcionalidade pertence ao sistema numérico anterior e foi desativada." },
      { status: 410, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/player/:path*",
    "/api/public/receipt-verification/:path*",
    "/api/internal/mercadopago/:path*",
    "/api/payments/mercadopago/:path*",
    "/api/cashier/purchases/:path*",
    "/api/cashier/prizes/:path*",
    "/api/cashier/rounds/:path*",
    "/api/cashier/settlements/:path*",
    "/api/cashier/summary/:path*",
    "/api/admin/cashiers/:path*",
    "/api/admin/payment-requests/:path*",
    "/api/admin/prize-credit-reconciliation/:path*",
    "/api/admin/prize-payment-requests/:path*",
    "/api/admin/prize-rules/:path*",
    "/api/admin/prizes/:path*",
    "/api/admin/rounds/:path*",
    "/api/admin/withdrawals/:path*",
    "/api/admin/test-wallet-credit/:path*",
    "/api/purchases/:path*",
    "/api/print-jobs/:path*",
    "/api/public/ticket-check/:path*",
  ],
};

