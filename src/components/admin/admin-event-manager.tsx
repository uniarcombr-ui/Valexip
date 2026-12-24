"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AdminEventFinancialOperations } from "@/components/admin/admin-event-financial-operations";

type Operator = { id: string; userId: string; active: boolean; user: { id: string; username: string; fullName: string | null; status: string } };
type Queue = { id: string; queueOrigin: "FREE" | "PAID"; status: string; groups: { id: string; sequence: number; status: string; eligibleCount: number; targetGroupSize: number }[] };
type Prize = {
  id: string; name: string; description: string | null; imageUrl: string | null; prizeType: string; fundingSource: "REVENUE_POOL" | "REGISTERED";
  declaredValueCents: number | null; redemptionInstructions: string | null; status: "ACTIVE" | "PAUSED" | "CLOSED" | "ARCHIVED";
  participationMode: "PAID_ONLY" | "FREE_ONLY" | "PAID_AND_FREE"; paidPriceCents: number | null;
  targetGroupSize: number; winnersPerGroup: number; ruleVersion: number;
};
type OccurrenceItem = {
  id: string; name: string; description: string | null; startsAt: string | null; endsAt: string | null;
  mode: "PAID" | "FREE"; status: "ACTIVE" | "PAUSED" | "CLOSED" | "ARCHIVED";
  prizes: { id: string; sourcePrizeId: string | null; name: string; status: string; queues: Queue[] }[];
};
type EventItem = {
  id: string; name: string; description: string | null; operators: Operator[]; prizes: Prize[]; occurrences: OccurrenceItem[];
};
type EventForm = { name: string; description: string };
type OccurrenceForm = { name: string; description: string; startsAt: string; endsAt: string; mode: "PAID" | "FREE" };
type PrizeForm = {
  name: string; description: string; imageUrl: string; prizeType: "MONETARY" | "PHYSICAL" | "SERVICE" | "OTHER"; fundingSource: "REVENUE_POOL" | "REGISTERED"; declaredValue: string;
  redemptionInstructions: string; status: "ACTIVE" | "PAUSED" | "CLOSED" | "ARCHIVED";
  participationMode: "PAID_ONLY" | "FREE_ONLY" | "PAID_AND_FREE"; paidPrice: string;
  targetGroupSize: string; winnersPerGroup: string;
};

const emptyEvent: EventForm = { name: "", description: "" };
const emptyOccurrence: OccurrenceForm = { name: "", description: "", startsAt: "", endsAt: "", mode: "FREE" };
const emptyPrize: PrizeForm = { name: "", description: "", imageUrl: "", prizeType: "MONETARY", fundingSource: "REGISTERED", declaredValue: "", redemptionInstructions: "", status: "ACTIVE", participationMode: "PAID_ONLY", paidPrice: "5,00", targetGroupSize: "250", winnersPerGroup: "1" };

function moneyToCents(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value.trim().replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : null;
}
function centsToMoney(value: number | null): string {
  return value == null ? "" : (value / 100).toFixed(2).replace(".", ",");
}
function dateToInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function AdminEventManager() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedPrizeId, setSelectedPrizeId] = useState("");
  const [selectedQueueOrigin, setSelectedQueueOrigin] = useState<"FREE" | "PAID">("FREE");
  const [createEvent, setCreateEvent] = useState<EventForm>(emptyEvent);
  const [editEvent, setEditEvent] = useState<EventForm>(emptyEvent);
  const [editOccurrence, setEditOccurrence] = useState<OccurrenceForm>(emptyOccurrence);
  const [newOccurrence, setNewOccurrence] = useState<OccurrenceForm>(emptyOccurrence);
  const [selectedTemplatePrizeIds, setSelectedTemplatePrizeIds] = useState<string[]>([]);
  const [occurrencePreparationKey, setOccurrencePreparationKey] = useState("");
  const [editOccurrenceSourceId, setEditOccurrenceSourceId] = useState<string | null | undefined>(undefined);
  const [createPrize, setCreatePrize] = useState<PrizeForm>(emptyPrize);
  const [operatorForm, setOperatorForm] = useState({ fullName: "", username: "", password: "" });
  const [editPrize, setEditPrize] = useState<PrizeForm>(emptyPrize);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [manualDrawIdempotencyKey, setManualDrawIdempotencyKey] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/events", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível carregar os eventos.");
      const nextEvents = body.events as EventItem[];
      setEvents(nextEvents);
      setSelectedEventId((current) => current && nextEvents.some((event) => event.id === current) ? current : nextEvents[0]?.id ?? "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao carregar eventos.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const selectedEvent = useMemo(() => events.find((event) => event.id === selectedEventId) ?? null, [events, selectedEventId]);
  const selectedOccurrence = useMemo(() => selectedEvent?.occurrences.find((occurrence) => occurrence.status === "ACTIVE" || occurrence.status === "PAUSED") ?? selectedEvent?.occurrences[0] ?? null, [selectedEvent]);
  const selectedPrize = useMemo(() => selectedEvent?.prizes.find((prize) => prize.id === selectedPrizeId) ?? null, [selectedEvent, selectedPrizeId]);
  const selectedOccurrencePrize = useMemo(() => selectedOccurrence?.prizes.find((prize) => prize.sourcePrizeId === selectedPrizeId) ?? null, [selectedOccurrence, selectedPrizeId]);
  const selectedQueue = selectedOccurrencePrize?.queues.find((queue) => queue.queueOrigin === selectedQueueOrigin) ?? selectedOccurrencePrize?.queues[0] ?? null;

  useEffect(() => {
    if (!selectedEvent) { // eslint-disable-line react-hooks/set-state-in-effect
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEditEvent(emptyEvent);
      setEditOccurrence(emptyOccurrence);
      setSelectedPrizeId(""); return;
    }
    setEditEvent({ name: selectedEvent.name, description: selectedEvent.description ?? "" });
    // The new occasion starts from the active reusable templates; the administrator can refine this selection.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedTemplatePrizeIds(selectedEvent.prizes.filter((prize) => prize.status === "ACTIVE" && prize.participationMode === "FREE_ONLY" && prize.paidPriceCents == null && prize.fundingSource === "REGISTERED").map((prize) => prize.id));
    // A new event must never reuse the previous event's preparation key.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOccurrencePreparationKey("");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNewOccurrence(emptyOccurrence);
    setSelectedPrizeId((current) => selectedEvent.prizes.some((prize) => prize.id === current) ? current : selectedEvent.prizes[0]?.id ?? "");
  }, [selectedEvent]);

  const selectedOccurrenceId = selectedOccurrence?.id ?? null;
  if (editOccurrenceSourceId !== selectedOccurrenceId) {
    setEditOccurrenceSourceId(selectedOccurrenceId);
    setEditOccurrence(selectedOccurrence ? {
      name: selectedOccurrence.name,
      description: selectedOccurrence.description ?? "",
      startsAt: dateToInput(selectedOccurrence.startsAt),
      endsAt: dateToInput(selectedOccurrence.endsAt),
      mode: selectedOccurrence.mode,
    } : emptyOccurrence);
  }

  useEffect(() => {
    if (!selectedPrize) { // eslint-disable-line react-hooks/set-state-in-effect
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEditPrize(emptyPrize); return;
    }
    setEditPrize({
      name: selectedPrize.name, description: selectedPrize.description ?? "", imageUrl: selectedPrize.imageUrl ?? "",
      prizeType: selectedPrize.prizeType as PrizeForm["prizeType"], fundingSource: selectedPrize.fundingSource, declaredValue: centsToMoney(selectedPrize.declaredValueCents),
      redemptionInstructions: selectedPrize.redemptionInstructions ?? "", status: selectedPrize.status,
      participationMode: selectedPrize.participationMode, paidPrice: centsToMoney(selectedPrize.paidPriceCents),
      targetGroupSize: String(selectedPrize.targetGroupSize), winnersPerGroup: String(selectedPrize.winnersPerGroup),
    });
  }, [selectedPrize]);

  async function send(url: string, method: string, data: unknown, extraHeaders: Record<string, string> = {}) {
    const response = await fetch(url, { method, headers: { "content-type": "application/json", ...extraHeaders }, body: JSON.stringify(data) });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Não foi possível salvar as alterações.");
    return body;
  }

  async function submitCreateEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice(""); setSaving(true);
    try {
      const body = await send("/api/admin/events", "POST", {
        name: createEvent.name, description: createEvent.description || null,
      });
      setCreateEvent(emptyEvent); setSelectedEventId(body.event.id);
      setNotice("Cadastro-base criado. Configure a primeira ocasião e depois cadastre os operadores.");
      await load();
      setSelectedEventId(body.event.id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao criar evento."); }
    finally { setSaving(false); }
  }

  async function submitEditEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedEvent) return;
    setError(""); setNotice(""); setSaving(true);
    try {
      await send(`/api/admin/events/${selectedEvent.id}`, "PATCH", {
        name: editEvent.name, description: editEvent.description || null,
      });
      setNotice("Cadastro-base do evento atualizado.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao atualizar evento."); }
    finally { setSaving(false); }
  }

  async function submitEditOccurrence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEvent || !selectedOccurrence) return;
    setError(""); setNotice(""); setSaving(true);
    try {
      await send(`/api/admin/events/${selectedEvent.id}/occurrences/${selectedOccurrence.id}`, "PATCH", {
        name: editOccurrence.name,
        description: editOccurrence.description || null,
        startsAt: editOccurrence.startsAt ? new Date(editOccurrence.startsAt).toISOString() : null,
        endsAt: editOccurrence.endsAt ? new Date(editOccurrence.endsAt).toISOString() : null,
        mode: editOccurrence.mode,
      });
      setNotice("Configuração operacional da ocasião atualizada.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao atualizar a ocasião."); }
    finally { setSaving(false); }
  }

  function updateNewOccurrence(patch: Partial<OccurrenceForm>) {
    setOccurrencePreparationKey("");
    setNewOccurrence((current) => ({ ...current, ...patch }));
  }

  async function submitPrepareOccurrence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEvent) return;
    const prizeIds = selectedTemplatePrizeIds.filter((id) =>
      selectedEvent.prizes.some((prize) => prize.id === id && prize.status === "ACTIVE"),
    );
    if (prizeIds.length === 0) {
      setError("Selecione ao menos um modelo de prêmio ativo para preparar a nova ocasião.");
      return;
    }
    setError(""); setNotice(""); setSaving(true);
    try {
      const idempotencyKey = occurrencePreparationKey || crypto.randomUUID();
      setOccurrencePreparationKey(idempotencyKey);
      await send(`/api/admin/events/${selectedEvent.id}/occurrences`, "POST", {
        name: newOccurrence.name,
        description: newOccurrence.description || null,
        startsAt: newOccurrence.startsAt ? new Date(newOccurrence.startsAt).toISOString() : null,
        endsAt: newOccurrence.endsAt ? new Date(newOccurrence.endsAt).toISOString() : null,
        mode: newOccurrence.mode,
        prizeIds,
      }, { "idempotency-key": idempotencyKey });
      setOccurrencePreparationKey("");
      setNewOccurrence(emptyOccurrence);
      setNotice("Nova ocasião preparada e pausada. Revise os prêmios e operadores e ative quando estiver pronto.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao preparar a nova ocasião.");
    } finally { setSaving(false); }
  }

  async function changeOccurrenceStatus(status: OccurrenceItem["status"]) {
    if (!selectedEvent || !selectedOccurrence) return;
    if ((status === "CLOSED" || status === "ARCHIVED") && !window.confirm("Confirma a alteração do estado desta ocasião? O histórico e os registros financeiros serão preservados.")) return;
    setError(""); setNotice(""); setSaving(true);
    try {
      await send(`/api/admin/events/${selectedEvent.id}/occurrences/${selectedOccurrence.id}`, "PATCH", { status });
      setNotice("Estado operacional da ocasião atualizado."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao alterar o estado da ocasião."); }
    finally { setSaving(false); }
  }

  function prizePayload(form: PrizeForm) {
    const targetGroupSize = Number(form.targetGroupSize);
    const winnersPerGroup = Number(form.winnersPerGroup);
    const declaredValueCents = moneyToCents(form.declaredValue);
    const paidPriceCents = form.participationMode === "FREE_ONLY" ? null : moneyToCents(form.paidPrice);
    if (!Number.isSafeInteger(targetGroupSize) || !Number.isSafeInteger(winnersPerGroup) || targetGroupSize < 1 || winnersPerGroup < 1 || winnersPerGroup > targetGroupSize) {
      throw new Error("Confira o tamanho do grupo e a quantidade de ganhadores.");
    }
    const participationMode = form.participationMode;
    if (participationMode !== "FREE_ONLY" && (paidPriceCents == null || paidPriceCents < 100)) throw new Error("Informe um valor de participação válido.");
    if (!form.description.trim() || !form.redemptionInstructions.trim()) throw new Error("Descreva o prêmio e informe como será entregue ou resgatado.");
    if (form.prizeType === "MONETARY" && form.fundingSource === "REGISTERED" && (declaredValueCents == null || declaredValueCents <= 0)) throw new Error("Informe o valor do prêmio em dinheiro.");
    if (form.declaredValue.trim() && declaredValueCents == null) throw new Error("Informe o valor do prêmio corretamente.");
    return {
      name: form.name, description: form.description, imageUrl: form.imageUrl || null, prizeType: form.prizeType,
      fundingSource: participationMode === "FREE_ONLY" ? "REGISTERED" : form.fundingSource,
      declaredValueCents, redemptionInstructions: form.redemptionInstructions, status: form.status,
      participationMode, paidPriceCents: participationMode === "FREE_ONLY" ? null : paidPriceCents, targetGroupSize, winnersPerGroup,
    };
  }

  async function submitCreatePrize(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedEvent) return;
    setError(""); setNotice(""); setSaving(true);
    try {
      const { status: _status, ...payload } = prizePayload(createPrize);
      const body = await send(`/api/admin/events/${selectedEvent.id}/prizes`, "POST", payload);
      setCreatePrize(emptyPrize); setSelectedPrizeId(body.prize.id);
      setNotice("Modelo reutilizável de prêmio cadastrado. Para utilizá-lo na ocasião atual, selecione-o e escolha incluir na ocasião."); await load(); setSelectedPrizeId(body.prize.id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao cadastrar prêmio."); }
    finally { setSaving(false); }
  }

  async function submitEditPrize(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedEvent || !selectedPrize) return;
    setError(""); setNotice(""); setSaving(true);
    try {
      await send(`/api/admin/events/${selectedEvent.id}/prizes/${selectedPrize.id}`, "PATCH", prizePayload(editPrize));
      setNotice("Cadastro padrão do prêmio atualizado. A alteração será usada nas próximas ocasiões; a ocasião atual e seu histórico não foram modificados."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao atualizar prêmio."); }
    finally { setSaving(false); }
  }


  async function closePrizeGroupManually() {
    if (!selectedEvent || !selectedPrize || !selectedQueue || !selectedOccurrencePrize) return;
    if (!window.confirm("Confirma o fechamento e o sorteio de todas as participações válidas deste grupo?")) return;
    setError(""); setNotice(""); setSaving(true);
    try {
      if (!selectedOccurrence) throw new Error("Nenhuma ocasião operacional está selecionada.");
      const idempotencyKey = manualDrawIdempotencyKey || crypto.randomUUID();
      setManualDrawIdempotencyKey(idempotencyKey);
      const outcome = await send(`/api/admin/events/${selectedEvent.id}/prizes/${selectedOccurrencePrize.id}/close`, "POST", {
        occurrenceId: selectedOccurrence.id,
        queueOrigin: selectedQueue.queueOrigin,
      }, { "idempotency-key": idempotencyKey });
      setManualDrawIdempotencyKey("");
      setNotice(`Grupo apurado manualmente. Participações válidas: ${outcome.group.eligibleCount}. Ganhadores: ${outcome.winners.map((winner: { code: string }) => winner.code).join(", ")}.`);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao finalizar grupo."); }
    finally { setSaving(false); }
  }

  return (
    <div className="feature-card admin-event-manager">
      <h2>Eventos, prêmios e filas independentes</h2>
      <p>Crie o cadastro-base do evento e configure datas, modalidade e estado em cada ocasião. Cadastre usuários operadores vinculados ao evento; o acesso é pelo login, não pelo aparelho físico.</p>
      {error ? <p role="alert" className="form-error">{error}</p> : null}
      {notice ? <p role="status" className="form-success">{notice}</p> : null}

      <form className="admin-round-create" onSubmit={submitCreateEvent}>
        <h3>Novo evento</h3>
        <label>Nome do evento<input required minLength={2} maxLength={120} value={createEvent.name} onChange={(e) => setCreateEvent({ ...createEvent, name: e.target.value })} /></label>
        <label>Descrição<textarea value={createEvent.description} onChange={(e) => setCreateEvent({ ...createEvent, description: e.target.value })} /></label>
                <button type="submit" disabled={saving}>{saving ? "Salvando..." : "Criar evento"}</button>
      </form>

      {loading ? <p>Carregando eventos...</p> : events.length === 0 ? <p>Nenhum evento cadastrado.</p> : (
        <>
          <label>Evento selecionado
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)}>
              {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
            </select>
          </label>
          {selectedEvent ? (
            <>
              <form className="admin-round-create" onSubmit={submitEditEvent}>
                <h3>Editar evento</h3>
                <label>Nome<input required value={editEvent.name} onChange={(e) => setEditEvent({ ...editEvent, name: e.target.value })} /></label>
                <label>Descrição<textarea value={editEvent.description} onChange={(e) => setEditEvent({ ...editEvent, description: e.target.value })} /></label>
                                 <button type="submit" disabled={saving}>Salvar cadastro-base</button>
              </form>

              <div className="admin-round-create">
                <h3>Configuração da ocasião</h3>
                {selectedOccurrence ? (
                  <>
                    <p><strong>{selectedOccurrence.name}</strong> — estado: {selectedOccurrence.status}</p>
                    <form onSubmit={submitEditOccurrence}>
                      <label>Nome da ocasião<input required minLength={2} value={editOccurrence.name} onChange={(e) => setEditOccurrence({ ...editOccurrence, name: e.target.value })} /></label>
                      <label>Descrição<textarea value={editOccurrence.description} onChange={(e) => setEditOccurrence({ ...editOccurrence, description: e.target.value })} /></label>
                      <label>Modalidade<select value={editOccurrence.mode} onChange={(e) => setEditOccurrence({ ...editOccurrence, mode: e.target.value as OccurrenceForm["mode"] })}><option value="FREE">Gratuita</option><option value="PAID">Paga</option></select></label>
                      <div className="admin-round-list">
                        <label>Início<input type="datetime-local" value={editOccurrence.startsAt} onChange={(e) => setEditOccurrence({ ...editOccurrence, startsAt: e.target.value })} /></label>
                        <label>Fim<input type="datetime-local" value={editOccurrence.endsAt} onChange={(e) => setEditOccurrence({ ...editOccurrence, endsAt: e.target.value })} /></label>
                      </div>
                      <button type="submit" disabled={saving || selectedOccurrence.status !== "PAUSED"}>Salvar configuração da ocasião</button>
                    </form>
                    <div className="round-actions">
                      {selectedOccurrence.status === "PAUSED" ? <button type="button" disabled={saving} onClick={() => void changeOccurrenceStatus("ACTIVE")}>Ativar ocasião</button> : null}
                      {selectedOccurrence.status === "ACTIVE" ? <button type="button" disabled={saving} onClick={() => void changeOccurrenceStatus("PAUSED")}>Pausar ocasião</button> : null}
                      {selectedOccurrence.status === "ACTIVE" || selectedOccurrence.status === "PAUSED" ? <button type="button" disabled={saving} onClick={() => void changeOccurrenceStatus("CLOSED")}>Encerrar ocasião</button> : null}
                      {selectedOccurrence.status === "CLOSED" ? <button type="button" disabled={saving} onClick={() => void changeOccurrenceStatus("ARCHIVED")}>Arquivar histórico da ocasião</button> : null}
                    </div>
                  </>
                ) : <p>Nenhuma ocasião foi preparada para este cadastro.</p>}
              </div>

              {selectedOccurrence?.status === "CLOSED" || selectedOccurrence?.status === "ARCHIVED" ? (
                <form className="admin-round-create" onSubmit={submitPrepareOccurrence}>
                  <h3>Preparar nova ocasião</h3>
                  <p>Será criada uma nova operação com IDs, snapshots e filas independentes. O histórico das ocasiões anteriores será preservado.</p>
                  <label>Nome da nova ocasião<input required minLength={2} maxLength={120} value={newOccurrence.name} onChange={(e) => updateNewOccurrence({ name: e.target.value })} /></label>
                  <label>Descrição<textarea value={newOccurrence.description} onChange={(e) => updateNewOccurrence({ description: e.target.value })} /></label>
                  <label>Modalidade da ocasião
                    <select value={newOccurrence.mode} onChange={(e) => {
                      const mode = e.target.value as OccurrenceForm["mode"];
                      updateNewOccurrence({ mode });
                      if (mode === "FREE") {
                        setSelectedTemplatePrizeIds((current) => current.filter((id) => {
                          const prize = selectedEvent.prizes.find((item) => item.id === id);
                          return prize?.status === "ACTIVE" && prize.participationMode === "FREE_ONLY"
                            && prize.paidPriceCents == null && prize.fundingSource === "REGISTERED";
                        }));
                      }
                    }}>
                      <option value="FREE">Gratuita</option>
                      <option value="PAID">Paga</option>
                    </select>
                  </label>
                  <div className="admin-round-list">
                    <label>Início<input type="datetime-local" value={newOccurrence.startsAt} onChange={(e) => updateNewOccurrence({ startsAt: e.target.value })} /></label>
                    <label>Fim<input type="datetime-local" value={newOccurrence.endsAt} onChange={(e) => updateNewOccurrence({ endsAt: e.target.value })} /></label>
                  </div>
                  <fieldset className="round-options">
                    <legend>Modelos de prêmios para esta ocasião</legend>
                    {selectedEvent.prizes.filter((prize) => prize.status === "ACTIVE").map((prize) => {
                      const incompatibleWithFree = newOccurrence.mode === "FREE"
                        && (prize.participationMode !== "FREE_ONLY" || prize.paidPriceCents != null || prize.fundingSource !== "REGISTERED");
                      return (
                        <label key={prize.id} className="round-option">
                          <input
                            type="checkbox"
                            checked={selectedTemplatePrizeIds.includes(prize.id)}
                            disabled={incompatibleWithFree}
                            onChange={(e) => {
                              setOccurrencePreparationKey("");
                              setSelectedTemplatePrizeIds((current) =>
                              e.target.checked
                                ? [...current, prize.id]
                                : current.filter((id) => id !== prize.id),
                              );
                            }}
                          />
                          <span>{prize.name} — {prize.participationMode === "FREE_ONLY" ? "gratuito" : prize.participationMode === "PAID_ONLY" ? "pago" : "pago e gratuito"}</span>
                        </label>
                      );
                    })}
                    {selectedEvent.prizes.every((prize) => prize.status !== "ACTIVE") ? <p>Não há modelos ativos. Cadastre e ative um prêmio antes de preparar a ocasião.</p> : null}
                  </fieldset>
                  <button type="submit" disabled={saving || selectedTemplatePrizeIds.length === 0}>Preparar nova ocasião pausada</button>
                </form>
              ) : null}

              <div className="admin-round-create">
                <h3>Histórico de ocasiões</h3>
                {selectedEvent.occurrences.length === 0 ? <p>Nenhuma ocasião registrada.</p> : (
                  <ul>
                    {selectedEvent.occurrences.map((occurrence) => (
                      <li key={occurrence.id}>{occurrence.name} — {occurrence.mode === "FREE" ? "gratuita" : "paga"} — {occurrence.status}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="admin-round-create">
                <h3>Operadores deste evento</h3>
                {selectedEvent.operators.length === 0 ? <p>Nenhum operador cadastrado ainda.</p> : (
                  <ul>{selectedEvent.operators.map((operator) => <li key={operator.id}>{operator.user.fullName || operator.user.username} — login: {operator.user.username} — {operator.active && operator.user.status === "ACTIVE" ? "Ativa" : "Inativa"}</li>)}</ul>
                )}
                <form onSubmit={async (event) => {
                  event.preventDefault(); setError(""); setNotice(""); setSaving(true);
                  try {
                    await send("/api/admin/events/" + selectedEvent.id + "/operators", "POST", operatorForm);
                    setOperatorForm({ fullName: "", username: "", password: "" });
                    setNotice("Operador cadastrado. O usuário deverá trocar a senha no primeiro acesso.");
                    await load();
                  } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao cadastrar maquininha."); }
                  finally { setSaving(false); }
                }}>
                  <label>Nome do operador<input required minLength={3} maxLength={120} value={operatorForm.fullName} onChange={(e) => setOperatorForm({ ...operatorForm, fullName: e.target.value })} /></label>
                  <label>Login exclusivo<input required minLength={3} maxLength={24} autoComplete="off" value={operatorForm.username} onChange={(e) => setOperatorForm({ ...operatorForm, username: e.target.value })} /></label>
                  <label>Senha inicial<input required type="password" minLength={6} maxLength={1024} autoComplete="new-password" value={operatorForm.password} onChange={(e) => setOperatorForm({ ...operatorForm, password: e.target.value })} /></label>
                  <button type="submit" disabled={saving}>Cadastrar operador</button>
                </form>
              </div>

              <form className="admin-round-create" onSubmit={submitCreatePrize}>
                <h3>Novo modelo reutilizável de prêmio</h3>
                <label>Nome do prêmio<input required value={createPrize.name} onChange={(e) => setCreatePrize({ ...createPrize, name: e.target.value })} /></label>
                <label>Descrição<textarea value={createPrize.description} onChange={(e) => setCreatePrize({ ...createPrize, description: e.target.value })} /></label>
                <label>Natureza do prêmio<select value={createPrize.prizeType} onChange={(e) => setCreatePrize({ ...createPrize, prizeType: e.target.value as PrizeForm["prizeType"] })}><option value="MONETARY">Dinheiro</option><option value="PHYSICAL">Produto / bem físico</option><option value="SERVICE">Serviço</option><option value="OTHER">Outro</option></select></label>
                <label>Origem do prêmio<select value={createPrize.fundingSource} onChange={(e) => setCreatePrize({ ...createPrize, fundingSource: e.target.value as PrizeForm["fundingSource"] })}><option value="REVENUE_POOL">Formado pela arrecadação</option><option value="REGISTERED">Prêmio previamente cadastrado</option></select></label>
                <label>Valor declarado do prêmio (R$)<input inputMode="decimal" value={createPrize.declaredValue} onChange={(e) => setCreatePrize({ ...createPrize, declaredValue: e.target.value })} /></label>
                <label>Instruções de resgate/entrega<textarea value={createPrize.redemptionInstructions} onChange={(e) => setCreatePrize({ ...createPrize, redemptionInstructions: e.target.value })} /></label>
                <label>Modalidade de participação<select value={createPrize.participationMode} onChange={(e) => setCreatePrize({ ...createPrize, participationMode: e.target.value as PrizeForm["participationMode"] })}><option value="PAID_ONLY">Somente paga</option><option value="FREE_ONLY">Somente gratuita</option><option value="PAID_AND_FREE">Paga e gratuita</option></select></label>
                {createPrize.participationMode !== "FREE_ONLY" ? <label>Valor da participação paga (R$)<input required inputMode="decimal" value={createPrize.paidPrice} onChange={(e) => setCreatePrize({ ...createPrize, paidPrice: e.target.value })} /></label> : null}
                <div className="admin-round-list">
                  <label>Tamanho-alvo do grupo<input required type="number" min="1" max="100000" value={createPrize.targetGroupSize} onChange={(e) => setCreatePrize({ ...createPrize, targetGroupSize: e.target.value })} /></label>
                  <label>Quantidade de ganhadores<input required type="number" min="1" max="100000" value={createPrize.winnersPerGroup} onChange={(e) => setCreatePrize({ ...createPrize, winnersPerGroup: e.target.value })} /></label>
                </div>
                <button type="submit" disabled={saving}>Cadastrar modelo de prêmio</button>
              </form>

              <div className="admin-round-create">
                <h3>Prêmios cadastrados</h3>
                <p>Modalidade do evento: {selectedOccurrence?.mode === "FREE" ? "Gratuito — sem pagamentos" : "Pago — cobrança Pix/dinheiro será controlada pelo módulo financeiro."}</p>
                {selectedEvent.prizes.length === 0 ? <p>Este evento ainda não possui prêmios.</p> : (
                  <label>Selecionar prêmio
                    <select value={selectedPrizeId} onChange={(e) => setSelectedPrizeId(e.target.value)}>
                      {selectedEvent.prizes.map((prize) => <option key={prize.id} value={prize.id}>{prize.name} — {prize.status}</option>)}
                    </select>
                  </label>
                )}
                {selectedPrize ? (
                  <>
                    {!selectedOccurrencePrize && selectedOccurrence && selectedOccurrence.status !== "CLOSED" && selectedOccurrence.status !== "ARCHIVED" ? (
                      <div>
                        <p>Este modelo ainda não foi incluído na ocasião selecionada. A inclusão cria um snapshot próprio e suas filas independentes, sem alterar o cadastro reutilizável.</p>
                        <button type="button" disabled={saving} onClick={async () => {
                          setError(""); setNotice(""); setSaving(true);
                          try {
                            await send(`/api/admin/events/${selectedEvent.id}/occurrences/${selectedOccurrence.id}/prizes`, "POST", { prizeId: selectedPrize.id });
                            setNotice("Prêmio incluído na ocasião. As filas foram criadas separadamente conforme a modalidade configurada.");
                            await load();
                          } catch (reason) {
                            setError(reason instanceof Error ? reason.message : "Falha ao incluir o prêmio na ocasião.");
                          } finally { setSaving(false); }
                        }}>Incluir modelo na ocasião atual</button>
                      </div>
                    ) : null}
                    {selectedOccurrencePrize?.queues.length ? (
                      <>
                        <label>Fila para administrar<select value={selectedQueue?.queueOrigin ?? selectedQueueOrigin} onChange={(e) => setSelectedQueueOrigin(e.target.value as "FREE" | "PAID")}><option value="FREE" disabled={!selectedOccurrencePrize.queues.some((queue) => queue.queueOrigin === "FREE")}>Gratuita</option><option value="PAID" disabled={!selectedOccurrencePrize.queues.some((queue) => queue.queueOrigin === "PAID")}>Paga</option></select></label>
                        <p>Fila {selectedQueue?.queueOrigin === "FREE" ? "gratuita" : "paga"}: {selectedQueue?.status ?? "não configurada"} · Grupo mais recente: {selectedQueue?.groups[0]?.sequence ?? "ainda não aberto"} · Cupons elegíveis: {selectedQueue?.groups[0]?.eligibleCount ?? 0} / {selectedQueue?.groups[0]?.targetGroupSize ?? selectedPrize.targetGroupSize}</p>
                        {selectedQueue?.groups[0]?.status === "OPEN" ? <button type="button" disabled={saving} onClick={() => void closePrizeGroupManually()}>Fechar grupo e sortear agora</button> : null}
                      </>
                    ) : <p>As filas desta ocasião ainda não foram configuradas.</p>}
                    <form onSubmit={submitEditPrize}>
                      <h3>Editar cadastro padrão do prêmio</h3>
                      <label>Nome<input required value={editPrize.name} onChange={(e) => setEditPrize({ ...editPrize, name: e.target.value })} /></label>
                      <label>Descrição<textarea value={editPrize.description} onChange={(e) => setEditPrize({ ...editPrize, description: e.target.value })} /></label>
                      <label>URL da imagem<input type="url" value={editPrize.imageUrl} onChange={(e) => setEditPrize({ ...editPrize, imageUrl: e.target.value })} /></label>
                      <label>Natureza do prêmio<select value={editPrize.prizeType} onChange={(e) => setEditPrize({ ...editPrize, prizeType: e.target.value as PrizeForm["prizeType"] })}><option value="MONETARY">Dinheiro</option><option value="PHYSICAL">Produto / bem físico</option><option value="SERVICE">Serviço</option><option value="OTHER">Outro</option></select></label>
                      <label>Origem do prêmio<select value={editPrize.fundingSource} onChange={(e) => setEditPrize({ ...editPrize, fundingSource: e.target.value as PrizeForm["fundingSource"] })}><option value="REVENUE_POOL">Formado pela arrecadação</option><option value="REGISTERED">Prêmio previamente cadastrado</option></select></label>
                      <label>Valor declarado (R$)<input inputMode="decimal" value={editPrize.declaredValue} onChange={(e) => setEditPrize({ ...editPrize, declaredValue: e.target.value })} /></label>
                      <label>Instruções de resgate/entrega<textarea value={editPrize.redemptionInstructions} onChange={(e) => setEditPrize({ ...editPrize, redemptionInstructions: e.target.value })} /></label>
                      <label>Status<select value={editPrize.status} onChange={(e) => setEditPrize({ ...editPrize, status: e.target.value as PrizeForm["status"] })}><option value="ACTIVE">Ativo</option><option value="PAUSED">Pausado</option><option value="CLOSED">Encerrado</option><option value="ARCHIVED">Arquivado</option></select></label>
                      <label>Modalidade<select value={editPrize.participationMode} onChange={(e) => setEditPrize({ ...editPrize, participationMode: e.target.value as PrizeForm["participationMode"] })}><option value="PAID_ONLY">Somente paga</option><option value="FREE_ONLY">Somente gratuita</option><option value="PAID_AND_FREE">Paga e gratuita</option></select></label>
                      {editPrize.participationMode !== "FREE_ONLY" ? <label>Valor da participação paga (R$)<input required inputMode="decimal" value={editPrize.paidPrice} onChange={(e) => setEditPrize({ ...editPrize, paidPrice: e.target.value })} /></label> : null}
                      <div className="admin-round-list">
                        <label>Tamanho-alvo padrão do grupo<input required type="number" min="1" max="100000" value={editPrize.targetGroupSize} onChange={(e) => setEditPrize({ ...editPrize, targetGroupSize: e.target.value })} /></label>
                        <label>Ganhadores por grupo<input required type="number" min="1" max="100000" value={editPrize.winnersPerGroup} onChange={(e) => setEditPrize({ ...editPrize, winnersPerGroup: e.target.value })} /></label>
                      </div>
                      <p>Estas alterações atualizam somente o cadastro reutilizável e serão copiadas para novas ocasiões. A configuração e a fila da ocasião atual permanecem inalteradas.</p>
                      <button type="submit" disabled={saving || selectedPrize.status === "CLOSED" || selectedPrize.status === "ARCHIVED"}>Salvar modelo para próximas ocasiões</button>
                    </form>
                  </>
                ) : null}
              </div>
            </>
          ) : null}
        </>
      )}
      <AdminEventFinancialOperations />
    </div>
  );
}
