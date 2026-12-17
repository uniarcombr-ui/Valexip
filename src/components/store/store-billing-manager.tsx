"use client";

import { useCallback, useEffect, useState } from "react";

type Billing = {
  id: string;
  amountCents: number;
  status: "PENDING" | "PROCESSING" | "PAID";
  pixCopyPaste: string | null;
  pixQrCodeBase64: string | null;
  couponCount?: number;
  createdAt: string;
  paidAt?: string | null;
};
type Summary = {
  billing: Billing | null;
  outstanding: { couponCount: number; amountCents: number };
};

function money(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function StoreBillingManager() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pixModalOpen, setPixModalOpen] = useState(false);
  const [modalBilling, setModalBilling] = useState<Billing | null>(null);
  const [pixCopied, setPixCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/store/billing", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar o financeiro.");
      const next = body as Summary;
      setSummary(next);
      if (next.billing?.status === "PAID") {
        setPixModalOpen(false);
        setModalBilling(null);
        setNotice("Pagamento confirmado pelo Asaas. Cobrança quitada!");
      } else if (pixModalOpen && next.billing) {
        setModalBilling(next.billing);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao consultar o financeiro.");
    } finally {
      setLoading(false);
    }
  }, [pixModalOpen]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  useEffect(() => {
    if (!pixModalOpen) return;
    const interval = window.setInterval(() => { void load(); }, 5000);
    return () => window.clearInterval(interval);
  }, [pixModalOpen, load]);

  useEffect(() => {
    if (!pixModalOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPixModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pixModalOpen]);

  async function createCharge() {
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/store/billing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível gerar a cobrança.");
      const created = body.billing as Billing;
      setModalBilling(created);
      setPixModalOpen(Boolean(created.pixQrCodeBase64 || created.pixCopyPaste));
      setNotice("Cobrança Pix preparada. Acompanhe a confirmação nesta janela.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao gerar a cobrança Pix.");
      await load();
    } finally {
      setCreating(false);
    }
  }

  async function copyPixCode() {
    const code = modalBilling?.pixCopyPaste;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setPixCopied(true);
      setNotice("Código Pix copiado com sucesso!");
      window.setTimeout(() => setPixCopied(false), 2400);
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione o código Pix e copie manualmente.");
    }
  }

  const openBilling = summary?.billing?.status !== "PAID" ? summary?.billing : null;

  return (
    <section className="feature-card" aria-labelledby="store-billing-heading">
      <span className="feature-label">Financeiro</span>
      <h2 id="store-billing-heading">Cobranças Pix</h2>
      {loading && !summary ? <p>Consultando valores pendentes…</p> : summary ? (
        <>
          <div className="round-options">
            <article className="round-option"><strong>{summary.outstanding.couponCount}</strong><br />Cupons ainda não quitados</article>
            <article className="round-option"><strong>{money(summary.outstanding.amountCents)}</strong><br />Valor pendente</article>
          </div>
          {summary.billing?.status === "PAID" ? (
            <div className="round-option" role="status">
              <h3>Pagamento confirmado</h3>
              <p><strong>{money(summary.billing.amountCents)}</strong></p>
              <p>{summary.billing.couponCount ?? "—"} cupons quitados nesta cobrança</p>
              {summary.billing.paidAt && <p>Confirmado em {new Date(summary.billing.paidAt).toLocaleString("pt-BR")}</p>}
              <p>O QR Code desta cobrança foi encerrado e não está mais disponível.</p>
            </div>
          ) : openBilling ? (
            <div className="round-option">
              <h3>Cobrança Pix em aberto</h3>
              <p><strong>{money(openBilling.amountCents)}</strong></p>
              <p>{openBilling.couponCount ?? "—"} cupons incluídos nesta cobrança</p>
              <p>Situação: <strong>{openBilling.status === "PENDING" ? "Aguardando pagamento" : "Em processamento"}</strong></p>
              {openBilling.pixQrCodeBase64 || openBilling.pixCopyPaste ? (
                <button type="button" onClick={() => { setModalBilling(openBilling); setPixModalOpen(true); }}>Ver QR Code Pix</button>
              ) : (
                <p role="status" className="note-inline">A cobrança está sem confirmação do QR Code. Tente gerar novamente para esta mesma cobrança. Não faça um Pix manual separado.</p>
              )}
            </div>
          ) : <p>Não há cobrança Pix em aberto.</p>}
          <div className="round-actions">
            <button type="button" onClick={() => void createCharge()} disabled={creating || loading || summary.outstanding.couponCount === 0}>
              {creating ? "Preparando cobrança…" : openBilling ? "Consultar cobrança Pix" : "Gerar cobrança Pix"}
            </button>
            <button type="button" onClick={() => void load()} disabled={loading || creating}>Atualizar</button>
          </div>
        </>
      ) : null}
      <div className="form-feedback-slot" aria-live="polite">
        {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
        {notice && <p role="status" className="note-inline form-feedback-success">{notice}</p>}
      </div>

      {pixModalOpen && modalBilling && modalBilling.status !== "PAID" && (
        <div
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setPixModalOpen(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", padding: 16, background: "rgba(0,0,0,.72)" }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="store-pix-dialog-title"
            style={{ width: "min(100%, 520px)", maxHeight: "90dvh", overflowY: "auto", padding: 20, borderRadius: 18, background: "var(--card, #1b2738)", border: "1px solid rgba(255,255,255,.2)", boxShadow: "0 18px 60px rgba(0,0,0,.45)" }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <h3 id="store-pix-dialog-title">Pague com Pix</h3>
              <button type="button" onClick={() => setPixModalOpen(false)} aria-label="Fechar QR Code Pix">Fechar</button>
            </div>
            <p><strong>{money(modalBilling.amountCents)}</strong> · {modalBilling.couponCount ?? summary?.billing?.couponCount ?? "—"} cupons</p>
            <p role="status">Aguardando confirmação do pagamento…</p>
            {modalBilling.pixQrCodeBase64 && (
              <p style={{ textAlign: "center" }}>
                <img src={`data:image/png;base64,${modalBilling.pixQrCodeBase64}`} alt="QR Code Pix para pagamento da cobrança da loja" width={320} height={320} style={{ width: "min(100%, 320px)", height: "auto", imageRendering: "pixelated" }} />
              </p>
            )}
            {modalBilling.pixCopyPaste && (
              <>
                <label htmlFor="store-billing-pix-code">Pix copia e cola</label>
                <textarea id="store-billing-pix-code" readOnly value={modalBilling.pixCopyPaste} rows={4} style={{ width: "100%" }} />
                <button
                  type="button"
                  onClick={() => void copyPixCode()}
                  aria-live="polite"
                  style={{
                    width: "100%",
                    minHeight: 54,
                    marginTop: 10,
                    border: pixCopied ? "1px solid #16a34a" : "1px solid #2563eb",
                    borderRadius: 12,
                    background: pixCopied ? "#15803d" : "#0645e8",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 17,
                    boxShadow: pixCopied ? "0 0 0 4px rgba(34,197,94,.18)" : "0 4px 12px rgba(6,69,232,.22)",
                    transform: pixCopied ? "scale(.98)" : "scale(1)",
                    transition: "background-color 220ms ease, box-shadow 220ms ease, transform 160ms ease, border-color 220ms ease",
                  }}
                >
                  {pixCopied ? "✓ Código copiado!" : "Copiar código Pix"}
                </button>
              </>
            )}
            <p className="note-inline">Esta janela consulta a confirmação automaticamente. Quando o Asaas confirmar o pagamento, ela será fechada e o QR Code será removido.</p>
            <button type="button" onClick={() => void load()} disabled={loading}>Verificar pagamento agora</button>
          </section>
        </div>
      )}
    </section>
  );
}
