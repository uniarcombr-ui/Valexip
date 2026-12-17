"use client";

import { useState } from "react";

type Config = { batchSize: number; winnersPerBatch: number; version: number; updatedAt: string } | null;

export function AdminSharedCouponDrawConfig({ initialConfig }: { initialConfig: Config }) {
  const [config, setConfig] = useState<Config>(initialConfig);
  const [batchSize, setBatchSize] = useState(initialConfig ? String(initialConfig.batchSize) : "");
  const [winners, setWinners] = useState(initialConfig ? String(initialConfig.winnersPerBatch) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice("");
    const size = Number(batchSize);
    const count = Number(winners);
    if (!Number.isSafeInteger(size) || size < 1 || size > 100000 ||
        !Number.isSafeInteger(count) || count < 1 || count > size) {
      setError("Informe um lote entre 1 e 100.000 cupons e ganhadores entre 1 e o tamanho do lote.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/coupon-draw-config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ batchSize: size, winnersPerBatch: count }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível salvar a configuração.");
      const saved = body.config as Config;
      setConfig(saved);
      setNotice("Configuração dos próximos lotes compartilhados atualizada.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao salvar a configuração.");
    } finally { setSaving(false); }
  }

  return <section className="feature-card" aria-labelledby="admin-shared-draw-heading">
    <span className="feature-label">Sorteio geral</span>
    <h2 id="admin-shared-draw-heading">Configuração dos lotes compartilhados</h2>
    <p>Esta regra é única para todas as lojas que escolheram sorteio compartilhado. Ela não é configurada no cadastro individual das lojas. As alterações valem para o próximo lote; o lote que já está em andamento mantém suas regras.</p>
    {config ? <p>Configuração atual: <strong>{config.batchSize} cupons por lote</strong> e <strong>{config.winnersPerBatch} ganhador(es)</strong> · Regra v{config.version}</p> : <p className="note-inline">A fila compartilhada ainda não foi configurada. Lojas compartilhadas não poderão emitir cupons até que esta regra seja definida.</p>}
    <form className="admin-round-create" onSubmit={submit}>
      <label>Quantidade de cupons por lote compartilhado
        <input type="number" inputMode="numeric" min="1" max="100000" step="1" value={batchSize} onChange={(event) => setBatchSize(event.target.value)} required />
      </label>
      <label>Quantidade de ganhadores por lote compartilhado
        <input type="number" inputMode="numeric" min="1" max={batchSize || "1"} step="1" value={winners} onChange={(event) => setWinners(event.target.value)} required />
      </label>
      <div className="round-actions"><button type="submit" disabled={saving}>{saving ? "Salvando…" : config ? "Alterar configuração global" : "Definir configuração global"}</button></div>
    </form>
    <div className="form-feedback-slot" aria-live="polite">
      {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
      {notice && <p role="status" className="note-inline form-feedback-success">{notice}</p>}
    </div>
  </section>;
}
