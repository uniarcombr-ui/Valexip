"use client";

import { useCallback, useEffect, useState } from "react";

type Award = {
  id: string;
  drawnAt: string;
  expiresAt: string;
  coupon: { publicCode: string };
  occurrence: { id: string; name: string; event: { name: string } };
  occurrencePrize: { name: string; declaredValueCents: number | null };
};

type Settlement = {
  occurrenceId: string;
  occurrenceName: string;
  eventName: string;
  accruedCents: number;
  settledCents: number;
  pendingCents: number;
  settlements: { id: string; amountCents: number; recipientName: string; paidAt: string; confirmedByAdmin: { username: string } }[];
};

function money(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function date(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export function AdminEventFinancialOperations() {
  const [awards, setAwards] = useState<Award[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [recipientNames, setRecipientNames] = useState<Record<string, string>>({});
  const [awardNames, setAwardNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const [awardResponse, settlementResponse] = await Promise.all([
        fetch("/api/admin/events/awards", { cache: "no-store" }),
        fetch("/api/admin/events/organizer-settlements", { cache: "no-store" }),
      ]);
      const [awardBody, settlementBody] = await Promise.all([awardResponse.json(), settlementResponse.json()]);
      if (!awardResponse.ok) throw new Error(awardBody.error ?? "Não foi possível carregar as entregas pendentes.");
      if (!settlementResponse.ok) throw new Error(settlementBody.error ?? "Não foi possível carregar os pagamentos dos eventos.");
      setError("");
      setAwards(awardBody.awards as Award[]);
      setSettlements(settlementBody.settlements as Settlement[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao carregar operações financeiras.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function confirmDelivery(awardId: string) {
    const recipientName = (awardNames[awardId] ?? "").trim();
    if (!recipientName) {
      setError("Informe o nome da pessoa ganhadora para confirmar a entrega.");
      return;
    }
    setSavingId(awardId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/events/awards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ awardId, recipientName }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível confirmar a entrega.");
      setNotice("Entrega do prêmio físico registrada.");
      setAwardNames((current) => ({ ...current, [awardId]: "" }));
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao confirmar entrega.");
    } finally {
      setSavingId("");
    }
  }

  async function registerSettlement(occurrenceId: string) {
    const recipientName = (recipientNames[occurrenceId] ?? "").trim();
    if (!recipientName) {
      setError("Informe o nome da pessoa que recebeu o pagamento.");
      return;
    }
    setSavingId(occurrenceId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/events/organizer-settlements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ occurrenceId, recipientName }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível registrar o pagamento.");
      setNotice("Pagamento externo da parcela do evento registrado.");
      setRecipientNames((current) => ({ ...current, [occurrenceId]: "" }));
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao registrar pagamento.");
    } finally {
      setSavingId("");
    }
  }

  return (
    <section className="admin-round-create" aria-labelledby="event-financial-operations-title">
      <h3 id="event-financial-operations-title">Entregas de prêmios e pagamentos dos eventos</h3>
      <p>Os registros abaixo são independentes. A confirmação de entrega de prêmio físico não quita a parcela do evento, e o pagamento externo do evento não altera o resgate do prêmio.</p>
      {error ? <p role="alert" className="form-error">{error}</p> : null}
      {notice ? <p role="status" className="form-success">{notice}</p> : null}
      {loading ? <p>Carregando operações...</p> : null}

      <div>
        <h4>Prêmios físicos aguardando entrega</h4>
        {!loading && awards.length === 0 ? <p>Nenhum prêmio físico pendente de entrega.</p> : null}
        {awards.map((award) => (
          <article key={award.id} className="admin-cashier-details">
            <p><strong>{award.occurrencePrize.name}</strong></p>
            <p>{award.occurrence.event.name} · {award.occurrence.name}</p>
            <p>Cupom: {award.coupon.publicCode}</p>
            <p>Sorteado em {date(award.drawnAt)} · Prazo até {date(award.expiresAt)}</p>
            <label>Nome da pessoa ganhadora
              <input
                required
                maxLength={160}
                value={awardNames[award.id] ?? ""}
                onChange={(event) => setAwardNames((current) => ({ ...current, [award.id]: event.target.value }))}
              />
            </label>
            <button type="button" disabled={Boolean(savingId)} onClick={() => void confirmDelivery(award.id)}>
              {savingId === award.id ? "Registrando..." : "Confirmar entrega"}
            </button>
          </article>
        ))}
      </div>

      <div>
        <h4>Parcela de 20% destinada à instituição beneficiária</h4>
        {!loading && settlements.length === 0 ? <p>Nenhuma ocasião cadastrada.</p> : null}
        {settlements.map((item) => (
          <article key={item.occurrenceId} className="admin-cashier-details">
            <p><strong>{item.eventName}</strong> · {item.occurrenceName}</p>
            <p>Valor acumulado confirmado: {money(item.accruedCents)}</p>
            <p>Já registrado como pago: {money(item.settledCents)}</p>
            <p><strong>Saldo pendente: {money(item.pendingCents)}</strong></p>
            {item.pendingCents > 0 && item.settlements.length === 0 ? (
              <>
                <label>Nome da pessoa que recebeu o dinheiro
                  <input
                    required
                    maxLength={160}
                    value={recipientNames[item.occurrenceId] ?? ""}
                    onChange={(event) => setRecipientNames((current) => ({ ...current, [item.occurrenceId]: event.target.value }))}
                  />
                </label>
                <button type="button" disabled={Boolean(savingId)} onClick={() => void registerSettlement(item.occurrenceId)}>
                  {savingId === item.occurrenceId ? "Registrando..." : "Registrar pagamento integral"}
                </button>
              </>
            ) : item.settlements.length > 0 ? (
              <p>Pagamento registrado em {date(item.settlements[0]!.paidAt)} · Recebedor: {item.settlements[0]!.recipientName} · Responsável: {item.settlements[0]!.confirmedByAdmin.username}</p>
            ) : <p>Não há saldo confirmado para pagamento.</p>}
          </article>
        ))}
      </div>
      <button type="button" className="secondary-button" disabled={loading || Boolean(savingId)} onClick={() => { setLoading(true); void load(); }}>Atualizar operações</button>
    </section>
  );
}
