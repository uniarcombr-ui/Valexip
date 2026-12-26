"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type EventTitlePrinterBridge = { imprimirTituloEventoJson?: (json: string, requestId: string) => void };
declare global { interface Window { AndroidPrinter?: EventTitlePrinterBridge; } }

type FreeQueue = { id: string; queueOrigin: "FREE"; status: string; groups: { id: string; sequence: number; status: string; targetGroupSize: number; eligibleCount: number }[] };
type Prize = {
  id: string; name: string; description: string | null; imageUrl: string | null; prizeType: string;
  declaredValueCents: number | null; redemptionInstructions: string | null;
  participationMode: "PAID_ONLY" | "FREE_ONLY" | "PAID_AND_FREE"; paidPriceCents: number | null;
  targetGroupSize: number; winnersPerGroup: number;
  queues: FreeQueue[];
};
type EventItem = { id: string; occurrenceId: string; name: string; description: string | null; mode: "PAID" | "FREE"; prizes: Prize[] };

export function EventOperatorWorkspace() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedPrizeId, setSelectedPrizeId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [issuing, setIssuing] = useState(false);
  const [lastCouponCode, setLastCouponCode] = useState("");
  const [printMessage, setPrintMessage] = useState("");
  const [printing, setPrinting] = useState(false);
  const printRequestIdRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/cashier/events", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível carregar os eventos autorizados.");
      const next = body.events as EventItem[];
      setEvents(next);
      setSelectedEventId((current) => current && next.some((event) => event.id === current) ? current : next[0]?.id ?? "");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao carregar eventos."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  useEffect(() => {
    function onPrintResult(event: Event) {
      const detail = (event as CustomEvent<{ requestId: string; success: boolean; error?: string }>).detail;
      if (!detail || detail.requestId !== printRequestIdRef.current) return;
      printRequestIdRef.current = null;
      setPrinting(false);
      setPrintMessage(detail.success ? "Título enviado à impressora." : (detail.error ?? "Falha na impressão."));
    }
    window.addEventListener("ape:event-title-print-result", onPrintResult);
    return () => window.removeEventListener("ape:event-title-print-result", onPrintResult);
  }, []);

  function printEventTitle(code: string, groupNumber: number) {
    const bridge = window.AndroidPrinter;
    if (!bridge?.imprimirTituloEventoJson || !selectedEvent || !selectedPrize) {
      setPrintMessage("Título emitido. A impressão térmica está disponível no aplicativo Android da maquininha.");
      return;
    }
    const requestId = globalThis.crypto.randomUUID();
    printRequestIdRef.current = requestId;
    setPrinting(true);
    setPrintMessage("");
    try {
      bridge.imprimirTituloEventoJson(JSON.stringify({
        code,
        url: window.location.origin + "/eventos/cupom/" + encodeURIComponent(code),
        eventName: selectedEvent.name,
        prizeName: selectedPrize.name,
        groupNumber,
      }), requestId);
    } catch {
      printRequestIdRef.current = null;
      setPrinting(false);
      setPrintMessage("Não foi possível iniciar a impressão. O título continua emitido e pode ser consultado pelo código.");
    }
  }

  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? null;
  const effectiveSelectedPrizeId = selectedEvent?.prizes.some((prize) => prize.id === selectedPrizeId)
    ? selectedPrizeId
    : selectedEvent?.prizes[0]?.id ?? "";
  const selectedPrize = selectedEvent?.prizes.find((prize) => prize.id === effectiveSelectedPrizeId) ?? null;
  const freeQueue = selectedPrize?.queues.find((queue) => queue.queueOrigin === "FREE") ?? null;


  async function issueFreeParticipation() {
    if (!selectedEvent || !selectedPrize) return;
    setError(""); setNotice(""); setIssuing(true);
    try {
      const response = await fetch(`/api/cashier/events/${selectedEvent.id}/prizes/${selectedPrize.id}/coupons`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ occurrenceId: selectedEvent.occurrenceId, idempotencyKey: crypto.randomUUID() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível emitir a participação.");
      const drawMessage = body.draw
        ? ` Grupo ${body.group.sequence} apurado automaticamente; ganhadores: ${body.draw.winners.map((winner: { code: string }) => winner.code).join(", ")}.`
        : "";
      setNotice(`Participação gratuita emitida. Código: ${body.coupon.code}.${drawMessage}`);
      setLastCouponCode(body.coupon.code);
      printEventTitle(body.coupon.code, body.group.sequence);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao emitir participação."); }
    finally { setIssuing(false); }
  }

  return (
    <section className="feature-card event-operator-workspace">
      <h1>Eventos e prêmios disponíveis</h1>
      <p>Este usuário é a identificação exclusiva desta maquininha. As vendas e os cupons ficam registrados no financeiro deste usuário, sem identificar o aparelho físico.</p>
      {error ? <p role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}
      {printMessage ? <p role="status">{printMessage}</p> : null}
      {lastCouponCode ? <p><a href={`/eventos/cupom/${encodeURIComponent(lastCouponCode)}`} target="_blank" rel="noreferrer">Consultar último cupom emitido</a></p> : null}
      {loading ? <p>Carregando eventos...</p> : events.length === 0 ? <p>Nenhum evento ativo está vinculado a este usuário. Procure o Administrador Geral.</p> : (
        <>
          <label>Evento
            <select value={selectedEventId} onChange={(event) => { setSelectedEventId(event.target.value); setLastCouponCode(""); }}>
              {events.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {selectedEvent ? (
            <>
              {selectedEvent.description ? <p>{selectedEvent.description}</p> : null}\n              <p>Modalidade: {selectedEvent.mode === "FREE" ? "Gratuito — sem pagamentos" : "Pago"}</p>
              {selectedEvent.prizes.length === 0 ? <p>Este evento ainda não possui prêmios ativos.</p> : (
                <>
                  <label>Prêmio / sorteio
                    <select value={effectiveSelectedPrizeId} onChange={(event) => setSelectedPrizeId(event.target.value)}>
                      {selectedEvent.prizes.map((prize) => <option key={prize.id} value={prize.id}>{prize.name}</option>)}
                    </select>
                  </label>
                  {selectedPrize ? (
                    <article className="admin-round-create">
                      <h2>{selectedPrize.name}</h2>
                      {selectedPrize.description ? <p>{selectedPrize.description}</p> : null}
                      <p>Modalidade: {selectedPrize.participationMode === "PAID_ONLY" ? "Somente paga" : selectedPrize.participationMode === "FREE_ONLY" ? "Somente gratuita" : "Paga e gratuita"}</p>
                      {selectedPrize.paidPriceCents != null ? <p>Valor da participação: R$ {(selectedPrize.paidPriceCents / 100).toFixed(2).replace(".", ",")}</p> : null}
                      <p>Grupo atual: {freeQueue?.groups[0]?.sequence ?? "aguardando primeira participação"}</p>
                      <p>Progresso: {freeQueue?.groups[0]?.eligibleCount ?? 0} / {freeQueue?.groups[0]?.targetGroupSize ?? selectedPrize.targetGroupSize}</p>
                      <p>Ganhadores por grupo: {selectedPrize.winnersPerGroup}</p>
                      {selectedPrize.redemptionInstructions ? <p>Resgate: {selectedPrize.redemptionInstructions}</p> : null}
                      {["FREE_ONLY", "PAID_AND_FREE"].includes(selectedPrize.participationMode) ? <button type="button" disabled={issuing || freeQueue?.status !== "ACTIVE"} onClick={() => void issueFreeParticipation()}>{issuing ? "Emitindo..." : "Emitir participação gratuita"}</button> : null}
                      {selectedPrize.participationMode !== "FREE_ONLY" ? <p>A participação paga será liberada após a integração da cobrança Pix e confirmação canônica do pagamento.</p> : null}
                    </article>
                  ) : null}
                </>
              )}
            </>
          ) : null}
        </>
      )}
      <button type="button" onClick={() => void load()} disabled={loading}>Atualizar eventos e prêmios</button>
    </section>
  );
}
