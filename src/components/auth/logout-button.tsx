"use client";
import { useState } from "react";

export function LogoutButton({ cashierApp = false, endpoint = "/api/auth/logout", redirectTo }: { cashierApp?: boolean; endpoint?: string; redirectTo?: string }) {
  const [busy, setBusy] = useState(false);
  async function logout() {
    if (busy) return;
    setBusy(true);
    try { await fetch(endpoint, { method: "POST", credentials: "same-origin" }); }
    finally { window.location.assign(redirectTo ?? (cashierApp ? "/cashier-app-login" : "/login")); }
  }
  return <button className="logout-button" type="button" onClick={logout} disabled={busy}>{busy ? "Saindo..." : "Sair"}</button>;
}
