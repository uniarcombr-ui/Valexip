"use client";

import { useCallback, useState } from "react";

type CouponRow = {
  id: string;
  publicCode: string;
  status: string;
  purchaseAmountCents: number;
  prizeModality: "PIX" | "GOODS";
  issuedAt: string;
  drawnAt: string | null;
  customerRedemptionDeadline: string | null;
  redeemedAt: string | null;
  storeClaimedAt: string | null;
  store: { id: string; name: string } | null;
  batch: {
    sequenceNumber: number;
    prizePerWinnerCents: number | null;
    prizePoolCents: number | null;
    bankReservedCents: number | null;
    platformShareCents: number | null;
    totalCommissionCents: number | null;
    prizeRuleVersion: number | null;
    status: string;
  } | null;
  nearDeadline: boolean;
  payout: null | {
    id: string;
    kind: string; method: string | null; status: string; amountCents: number;
    providerFailureReason: string | null; requestedAt: string | null; paidAt: string | null; updatedAt: string;
    transferAttempts: {
      id: string; attemptNumber: number; status: string; providerStatus: string | null;
      providerFailureReason: string | null; providerTransferId: string | null;
      requestedAt: string | null; paidAt: string | null; authorizedAt: string | null;
      authorizationReason: string | null; authorizedBy: { username: string } | null;
    }[];
  };
};

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const date = (value: string | null) => value ? new Date(value).toLocaleString("pt-BR") : "—";
const labels: Record<string, string> = {
  ACTIVE: "Aguardando grupo", WINNER: "Premiado", REDEEMED: "Resgatado",
  EXPIRED: "Expirado", STORE_CLAIMABLE: "Disponível para a loja", STORE_REDEEMED: "Resgatado pela loja",
};

export function AdminCouponMonitor() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [status, setStatus] = useState("");
  const [code, setCode] = useState("");
  const [appliedStatus, setAppliedStatus] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [retryingPayoutId, setRetryingPayoutId] = useState<string | null>(null);

  const load = useCallback(async (nextPage = 1, filterStatus = appliedStatus, filterCode = appliedCode) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(nextPage), limit: "30" });
      if (filterStatus) params.set("status", filterStatus);
      if (filterCode.trim()) params.set("code", filterCode.trim());
      const response = await fetch(`/api/admin/coupons?${params}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar os cupons.");
      setCoupons(body.coupons as CouponRow[]);
      setPage(body.page);
      setPages(body.pages);
      setTotal(body.total);
      setSearched(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao consultar cupons.");
    } finally {
      setLoading(false);
    }
  }, [appliedStatus, appliedCode]);

  const retryPayout = async (payoutId: string) => {
    const reason = window.prompt("Informe o motivo da nova tentativa (mínimo de 10 caracteres):")?.trim();
    if (!reason) return;
    if (reason.length < 10 || reason.length > 500) {
      setError("O motivo deve conter entre 10 e 500 caracteres.");
      return;
    }
    if (!window.confirm("O Asaas confirmou falha terminal da transferência anterior. Autorizar uma nova transferência Pix?")) return;
    setRetryingPayoutId(payoutId);
    setError("");
    try {
      const response = await fetch(`/api/admin/coupon-payouts/${encodeURIComponent(payoutId)}/retry`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível autorizar a nova tentativa.");
      await load(page);
    } catch (reasonError) {
      setError(reasonError instanceof Error ? reasonError.message : "Falha ao autorizar nova tentativa.");
    } finally {
      setRetryingPayoutId(null);
    }
  };

  return (
    <section className="feature-card admin-coupon-monitor" aria-labelledby="admin-coupon-monitor-heading">
      <span className="feature-label">Consulta global</span>
      <h2 id="admin-coupon-monitor-heading">Cupons e premiações</h2>
      <form className="admin-round-create" onSubmit={(event) => { event.preventDefault(); setAppliedStatus(status); setAppliedCode(code); setPage(1); void load(1, status, code); }}>
        <label>Código do cupom
          <input value={code} onChange={(event) => setCode(event.target.value)} maxLength={24} />
        </label>
        <label>Situação
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Todas</option>
            <option value="ACTIVE">Aguardando grupo</option>
            <option value="WINNER">Premiados</option>
            <option value="REDEEMED">Resgatados</option>
            <option value="EXPIRED">Expirados</option>
            <option value="STORE_CLAIMABLE">Disponíveis para a loja</option>
            <option value="STORE_REDEEMED">Resgatados pela loja</option>
          </select>
        </label>
        <button type="submit" disabled={loading}>Consultar</button>
      </form>
      <p className="note-inline">{total.toLocaleString("pt-BR")} cupons encontrados.</p>
      {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
      {loading ? <p>Carregando…</p> : coupons.length === 0 ? <p>{searched ? "Nenhum cupom encontrado." : "Use Consultar para carregar os cupons."}</p> : (
        <div className="admin-round-list">
          {coupons.map((coupon) => {
            const deadline = coupon.customerRedemptionDeadline ? new Date(coupon.customerRedemptionDeadline) : null;
            return (
              <article className="round-option" key={coupon.id}>
                <strong>{coupon.store?.name ?? "Histórico sem loja vinculada"} · {labels[coupon.status] ?? coupon.status}</strong>
                <p>Cupom: <strong>{coupon.publicCode}</strong> · Modalidade: <strong>{coupon.prizeModality === "PIX" ? "Prêmio Pix" : "Prêmio Mercadoria"}</strong> · {coupon.batch ? `Grupo #${coupon.batch.sequenceNumber}` : "Registro histórico"}</p>
                <p>Compra: <strong>{money(coupon.purchaseAmountCents)}</strong> · Prêmio individual: <strong>{coupon.batch?.prizePerWinnerCents == null ? "—" : money(coupon.batch.prizePerWinnerCents)}</strong></p>
                {coupon.batch?.prizePoolCents != null && <p>Comissões: <strong>{money(coupon.batch.totalCommissionCents ?? 0)}</strong> · Fundo: <strong>{money(coupon.batch.prizePoolCents)}</strong> · Plataforma: <strong>{money(coupon.batch.platformShareCents ?? 0)}</strong> · Reserva da banca: <strong>{money(coupon.batch.bankReservedCents ?? 0)}</strong></p>}
                <p>Emitido: {date(coupon.issuedAt)} · Sorteado: {date(coupon.drawnAt)}</p>
                {deadline && <p>Prazo do cliente: <strong>{date(coupon.customerRedemptionDeadline)}</strong>{coupon.nearDeadline ? " · Atenção: prazo próximo ou vencido" : ""}</p>}
                {coupon.payout && <p>Pagamento: <strong>{coupon.payout.status}</strong> · {money(coupon.payout.amountCents)} · Atualizado: {date(coupon.payout.updatedAt)}</p>}
                {coupon.payout?.status === "FAILED" && <p role="alert" className="form-feedback-error">Falha: {coupon.payout.providerFailureReason ?? "Revisão necessária"}</p>}
                {coupon.payout?.transferAttempts.map((attempt) => (
                  <p key={attempt.id}>
                    Tentativa #{attempt.attemptNumber}: <strong>{attempt.status}</strong>
                    {attempt.providerStatus ? ` · Asaas: ${attempt.providerStatus}` : ""}
                    {attempt.providerFailureReason ? ` · ${attempt.providerFailureReason}` : ""}
                    {attempt.authorizedBy ? ` · Autorizada por ${attempt.authorizedBy.username}` : ""}
                  </p>
                ))}
                {coupon.payout?.status === "FAILED"
                  && coupon.payout.transferAttempts.at(-1)?.status === "FAILED"
                  && coupon.payout.transferAttempts.at(-1)?.providerTransferId
                  && <button type="button" disabled={retryingPayoutId === coupon.payout.id || loading}
                    onClick={() => void retryPayout(coupon.payout!.id)}>
                    {retryingPayoutId === coupon.payout.id ? "Consultando Asaas…" : "Autorizar nova tentativa Pix"}
                  </button>}
                {coupon.redeemedAt && <p>Resgatado em: {date(coupon.redeemedAt)}</p>}
                {coupon.storeClaimedAt && <p>Resgatado pela loja em: {date(coupon.storeClaimedAt)}</p>}
              </article>
            );
          })}
        </div>
      )}
      <div className="round-actions">
        <button type="button" disabled={loading || page <= 1} onClick={() => void load(page - 1)}>Anterior</button>
        <span>Página {page} de {pages}</span>
        <button type="button" disabled={loading || page >= pages} onClick={() => void load(page + 1)}>Próxima</button>
      </div>
    </section>
  );
}
