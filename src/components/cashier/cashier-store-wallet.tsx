"use client";

import { useEffect, useState } from "react";

type WalletResponse = {
  balanceCents: number;
  withdrawableCents: number;
  withdrawalEnabled: boolean;
  entries: Array<{
    id: string; type: string; description: string; amountCents: number;
    receiptCode: string; couponCode: string; batchNumber: number; createdAt: string;
  }>;
};

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function CashierStoreWallet({ onBack }: { onBack: () => void }) {
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/cashier/wallet", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar a carteira.");
        if (active) setWallet(body as WalletResponse);
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Falha ao consultar a carteira."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <section className="feature-card cashier-store-wallet" aria-labelledby="cashier-store-wallet-heading">
      <div className="cashier-coupon-lookup-backbar">
        <button type="button" className="cashier-terminal-back" onClick={onBack}>← VOLTAR</button>
      </div>
      <span className="feature-label">Financeiro da loja</span>
      <h2 id="cashier-store-wallet-heading">Carteira da loja</h2>
      {loading ? <p>Carregando saldo…</p> : error ? <p role="alert" className="form-feedback-error">{error}</p> : wallet && <>
        <p>Saldo registrado</p>
        <strong className="cashier-wallet-balance">{money(wallet.balanceCents)}</strong>
        <p className="note-inline">Créditos de mercadorias entregues e confirmadas pela maquininha.</p>
        <p className="note-inline">O saque Pix ainda não está habilitado nesta etapa. Nenhum valor será transferido automaticamente.</p>
        <h3>Histórico de créditos</h3>
        {wallet.entries.length === 0 ? <p>Nenhum crédito registrado.</p> : <div className="admin-round-list">
          {wallet.entries.map((entry) => <article className="round-option" key={entry.id}>
            <strong>{entry.description} · {money(entry.amountCents)}</strong>
            <p>Título: {entry.couponCode} · Grupo #{entry.batchNumber}</p>
            <p>Comprovante: {entry.receiptCode}</p>
            <p>{new Date(entry.createdAt).toLocaleString("pt-BR")}</p>
          </article>)}
        </div>}
      </>}
    </section>
  );
}
