"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { CashierCouponForm } from "@/components/cashier/cashier-coupon-form";
import { CashierCouponLookup } from "@/components/cashier/cashier-coupon-lookup";
import { LogoutButton } from "@/components/auth/logout-button";

export function CashierWorkspace({ appMode = false }: { appMode?: boolean }) {
  const [screen, setScreen] = useState<"sale" | "lookup">("sale");
  const goHome = useCallback(() => setScreen("sale"), []);

  useEffect(() => {
    const keepCashierScreen = () => {
      window.history.pushState({ cashierWorkspace: true }, "", window.location.href);
    };
    keepCashierScreen();
    window.addEventListener("popstate", keepCashierScreen);
    return () => window.removeEventListener("popstate", keepCashierScreen);
  }, []);

  return (
    <main className={`cashier-workspace${appMode ? " cashier-workspace-app" : ""}`}>
      {appMode && (
        <header className="cashier-workspace-header">
          <Image
            src="/images/brand/ape-logo.svg"
            alt="APE — Assessoria de Promoção e Eventos"
            width={380}
            height={127}
            priority
            className="cashier-workspace-brand"
          />
        </header>
      )}
      {screen === "sale"
        ? <CashierCouponForm appMode={appMode} onScan={() => setScreen("lookup")} />
        : <CashierCouponLookup onHome={goHome} />}
      {appMode && (
        <footer className="cashier-workspace-footer">
          <LogoutButton cashierApp />
        </footer>
      )}
    </main>
  );
}
