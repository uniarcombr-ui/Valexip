"use client";

import { useCallback, useEffect, useState } from "react";

type Store = {
  id: string;
  name: string;
  status: "ACTIVE" | "BLOCKED" | "PENDING";
  couponDrawMode: "INDIVIDUAL" | "SHARED";
  couponBatchSize: number | null;
  couponWinnersPerBatch: number | null;
  couponDrawRuleVersion: number;
  couponLimit: number;
  commissionRateBasisPoints: number;
  storePixKey: { keyMasked: string; keyType: string; validated: boolean } | null;
  createdAt: string;
  adminUser: { id: string; username: string; fullName: string | null; whatsapp: string | null; status: string };
  _count: { users: number };
};

const emptyForm = {
  name: "", adminFullName: "", username: "", password: "", whatsapp: "",
  couponDrawMode: "", couponBatchSize: "", couponWinnersPerBatch: "", couponLimit: "100", commissionPercent: "", storePixKey: "", storePixKeyType: "CPF", storePixKeyOwnershipConfirmed: false,
};

export function AdminStoreManager() {
  const [stores, setStores] = useState<Store[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [editingDrawMode, setEditingDrawMode] = useState<"INDIVIDUAL" | "SHARED">("INDIVIDUAL");
  const [editingBatchSize, setEditingBatchSize] = useState("");
  const [editingWinners, setEditingWinners] = useState("");
  const [editingCouponLimit, setEditingCouponLimit] = useState("100");
  const [editingCommissionPercent, setEditingCommissionPercent] = useState("");
  const [editingPixKey, setEditingPixKey] = useState("");
  const [editingPixKeyType, setEditingPixKeyType] = useState("CPF");
  const [editingPixKeyOwnershipConfirmed, setEditingPixKeyOwnershipConfirmed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/stores", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível carregar as lojas.");
      setStores(body.stores as Store[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao carregar as lojas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function saveStoreRules(storeId: string) {
    setError(""); setNotice("");
    const batchSize = Number(editingBatchSize);
    const winners = Number(editingWinners);
    const couponLimit = Number(editingCouponLimit);
    const commissionPercent = Number(editingCommissionPercent.trim().replace(",", "."));
    if (!Number.isSafeInteger(couponLimit) || couponLimit < 1 || couponLimit > 100000) { setError("Informe um limite de cupons válido."); return; }
    if (!Number.isFinite(commissionPercent) || commissionPercent < 0.01 || commissionPercent > 100 || Math.abs(commissionPercent * 100 - Math.round(commissionPercent * 100)) > 0.000001) { setError("Informe uma comissão entre 0,01% e 100%, com até duas casas decimais."); return; }
    if (editingDrawMode === "INDIVIDUAL" && (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 100000 || !Number.isSafeInteger(winners) || winners < 1 || winners > batchSize)) {
      setError("O lote individual deve ter de 1 a 100.000 cupons e os ganhadores devem estar entre 1 e o tamanho do lote."); return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/stores/${storeId}`, {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ couponDrawMode: editingDrawMode, ...(editingDrawMode === "INDIVIDUAL" ? { couponBatchSize: batchSize, couponWinnersPerBatch: winners } : {}), couponLimit, commissionRateBasisPoints: Math.round(commissionPercent * 100), ...(editingPixKey.trim() ? { storePixKey: editingPixKey.trim(), storePixKeyType: editingPixKeyType, storePixKeyOwnershipConfirmed: editingPixKeyOwnershipConfirmed } : {}) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível atualizar as regras da loja.");
      setEditingStoreId(null); setEditingDrawMode("INDIVIDUAL"); setEditingBatchSize(""); setEditingWinners(""); setEditingCouponLimit("100"); setEditingCommissionPercent(""); setEditingPixKey("");
      setNotice("Regras operacionais da loja atualizadas.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao atualizar as regras da loja.");
    } finally { setSaving(false); }
  }

  async function changeStoreStatus(storeId: string, status: "ACTIVE" | "BLOCKED") {
    setError(""); setNotice(""); setSaving(true);
    try {
      const response = await fetch(`/api/admin/stores/${storeId}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível alterar o status da loja.");
      setNotice(status === "BLOCKED" ? "Loja bloqueada. Sessões dos acessos vinculados foram encerradas." : "Loja ativada.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao alterar o status da loja.");
    } finally { setSaving(false); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice("");
    const limit = Number(form.couponLimit);
    const batchSize = Number(form.couponBatchSize);
    const winners = Number(form.couponWinnersPerBatch);
    const commissionPercent = Number(form.commissionPercent.trim().replace(",", "."));
    if (form.couponDrawMode !== "INDIVIDUAL" && form.couponDrawMode !== "SHARED") { setError("Confirme com o proprietário e selecione a modalidade de sorteio da loja."); return; }
    if (!Number.isFinite(commissionPercent) || commissionPercent < 0.01 || commissionPercent > 100 || Math.abs(commissionPercent * 100 - Math.round(commissionPercent * 100)) > 0.000001) { setError("Informe uma comissão entre 0,01% e 100%, com até duas casas decimais."); return; }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100000) {
      setError("Informe um limite válido de cupons."); return;
    }
    if (form.couponDrawMode === "INDIVIDUAL" && (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 100000 || !Number.isSafeInteger(winners) || winners < 1 || winners > batchSize)) {
      setError("O lote individual deve ter de 1 a 100.000 cupons e os ganhadores devem estar entre 1 e o tamanho do lote."); return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/stores", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.name, adminFullName: form.adminFullName, username: form.username,
          password: form.password, whatsapp: form.whatsapp,
          couponDrawMode: form.couponDrawMode, ...(form.couponDrawMode === "INDIVIDUAL" ? { couponBatchSize: batchSize, couponWinnersPerBatch: winners } : {}), couponLimit: limit, commissionRateBasisPoints: Math.round(commissionPercent * 100),
          storePixKey: form.storePixKey, storePixKeyType: form.storePixKeyType, storePixKeyOwnershipConfirmed: form.storePixKeyOwnershipConfirmed,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error([body.error ?? "Não foi possível cadastrar a loja.", body.reference ? `Referência: ${body.reference}` : ""].filter(Boolean).join(" "));
      setForm(emptyForm);
      setNotice("Loja e administrador cadastrados. O administrador deverá trocar a senha no primeiro acesso.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao cadastrar a loja.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="feature-card" aria-labelledby="admin-stores-heading">
    <span className="feature-label">Estabelecimentos</span>
    <h2 id="admin-stores-heading">Lojas e administradores</h2>
    <p>Cadastre a loja e seu administrador. O administrador da loja será responsável por criar os acessos operacionais das maquininhas. A comissão é configurada individualmente para cada loja e aplicada a todas as compras a partir de R$ 1,00, sem limite máximo.</p>
    <form className="admin-round-create" onSubmit={submit}>
      <h3>Cadastrar loja</h3>
      <label>Nome do estabelecimento
        <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} minLength={2} maxLength={160} required />
      </label>
      <label>Nome completo do administrador
        <input value={form.adminFullName} onChange={(event) => setForm({ ...form, adminFullName: event.target.value })} minLength={3} maxLength={120} required />
      </label>
      <label>Usuário de acesso
        <input autoComplete="username" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} minLength={3} maxLength={24} pattern="[A-Za-z0-9_.-]+" required />
      </label>
      <label>Senha inicial
        <input type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength={6} maxLength={1024} required />
      </label>
      <label>WhatsApp do administrador
        <input type="tel" value={form.whatsapp} onChange={(event) => setForm({ ...form, whatsapp: event.target.value })} minLength={10} maxLength={24} required />
      </label>
      <label>Comissão do aplicativo (%)
        <input type="number" inputMode="decimal" min="0.01" max="100" step="0.01" placeholder="Ex.: 5,00" value={form.commissionPercent} onChange={(event) => setForm({ ...form, commissionPercent: event.target.value })} required />
      </label>
      <label>Modalidade de sorteio da loja
        <select value={form.couponDrawMode} onChange={(event) => setForm({ ...form, couponDrawMode: event.target.value })} required>
          <option value="">Selecione conforme a escolha do proprietário</option>
          <option value="INDIVIDUAL">Sorteio individual — somente esta loja</option>
          <option value="SHARED">Sorteio compartilhado — fila geral</option>
        </select>
      </label>
      {form.couponDrawMode === "INDIVIDUAL" ? <>
        <label>Quantidade de cupons por lote individual
          <input type="number" inputMode="numeric" min="1" max="100000" step="1" value={form.couponBatchSize} onChange={(event) => setForm({ ...form, couponBatchSize: event.target.value })} required />
        </label>
        <label>Quantidade de ganhadores por lote individual
          <input type="number" inputMode="numeric" min="1" max={form.couponBatchSize || "1"} step="1" value={form.couponWinnersPerBatch} onChange={(event) => setForm({ ...form, couponWinnersPerBatch: event.target.value })} required />
        </label>
      </> : <p className="note-inline">Esta loja participará somente da fila compartilhada. O tamanho dos lotes e a quantidade de ganhadores serão definidos em uma tela global separada do Administrador Geral.</p>}
      <label>Tipo da chave Pix da loja
        <select value={form.storePixKeyType} onChange={(event) => setForm({ ...form, storePixKeyType: event.target.value })}>
          <option value="CPF">CPF</option><option value="CNPJ">CNPJ</option><option value="EMAIL">E-mail</option><option value="PHONE">Telefone</option><option value="EVP">Chave aleatória</option>
        </select>
      </label>
      <label>Chave Pix da loja (para repasses)
        <input value={form.storePixKey} onChange={(event) => setForm({ ...form, storePixKey: event.target.value })} maxLength={200} required />
      </label>
      <label className="checkbox-label"><input type="checkbox" checked={form.storePixKeyOwnershipConfirmed} onChange={(event) => setForm({ ...form, storePixKeyOwnershipConfirmed: event.target.checked })} /> Confirmo que a titularidade desta chave Pix foi conferida.</label>
      <label>Limite de cupons por ciclo de cobrança
        <input type="number" inputMode="numeric" min="1" max="100000" step="1" value={form.couponLimit} onChange={(event) => setForm({ ...form, couponLimit: event.target.value })} required />
      </label>
      <div className="round-actions">
        <button type="submit" disabled={saving}>{saving ? "Cadastrando…" : "Criar loja e administrador"}</button>
      </div>
    </form>
    <div className="form-feedback-slot" aria-live="polite">
      {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
      {notice && <p role="status" className="note-inline form-feedback-success">{notice}</p>}
    </div>
    <h3>Lojas cadastradas</h3>
    {loading ? <p>Carregando lojas…</p> : stores.length === 0 ? <p>Nenhuma loja cadastrada.</p> : <div className="admin-round-list">
      {stores.map((store) => <article className="round-option" key={store.id}>
        <strong>{store.name}</strong>
        <p>Administrador: {store.adminUser.fullName || store.adminUser.username} · Usuário: {store.adminUser.username}</p>
        <p>Chave Pix da loja: <strong>{store.storePixKey?.keyMasked ?? "Não cadastrada"}</strong> · {store.storePixKey?.keyType ?? "—"} · {store.storePixKey?.validated ? "Titularidade validada" : "Aguardando validação"}</p>
        <p>Comissão do aplicativo: <strong>{(store.commissionRateBasisPoints / 100).toFixed(2).replace(".", ",")}%</strong> · Modalidade: <strong>{store.couponDrawMode === "SHARED" ? "Fila compartilhada" : "Lote individual"}</strong>{store.couponDrawMode === "INDIVIDUAL" ? <> · Lote: <strong>{store.couponBatchSize} cupons</strong> · Ganhadores: <strong>{store.couponWinnersPerBatch}</strong> · Regra v{store.couponDrawRuleVersion}</> : " · Configuração definida na tela global"} · Limite por ciclo: <strong>{store.couponLimit} cupons</strong></p>
        {editingStoreId === store.id ? <div className="round-actions">
          <label>Modalidade de sorteio <select value={editingDrawMode} onChange={(event) => setEditingDrawMode(event.target.value as "INDIVIDUAL" | "SHARED")}><option value="INDIVIDUAL">Individual — somente esta loja</option><option value="SHARED">Compartilhado — fila geral</option></select></label>
          <label>Comissão do aplicativo (%) <input type="number" inputMode="decimal" min="0.01" max="100" step="0.01" value={editingCommissionPercent} onChange={(event) => setEditingCommissionPercent(event.target.value)} /></label>
          {editingDrawMode === "INDIVIDUAL" ? <>
            <label>Quantidade de cupons por lote individual <input type="number" inputMode="numeric" min="1" max="100000" step="1" value={editingBatchSize} onChange={(event) => setEditingBatchSize(event.target.value)} /></label>
            <label>Quantidade de ganhadores por lote individual <input type="number" inputMode="numeric" min="1" max={editingBatchSize || "1"} step="1" value={editingWinners} onChange={(event) => setEditingWinners(event.target.value)} /></label>
          </> : <p className="note-inline">Esta loja usará a fila compartilhada. A regra do lote é configurada na tela global.</p>}
          <label>Limite de cupons por ciclo de cobrança <input type="number" inputMode="numeric" min="1" max="100000" step="1" value={editingCouponLimit} onChange={(event) => setEditingCouponLimit(event.target.value)} /></label>
          <p className="note-inline">A modalidade nova vale apenas para novas emissões. Lotes já abertos não são movidos nem alterados. Na modalidade individual, a regra nova vale no próximo lote da loja.</p>
          <label>Nova chave Pix (opcional; alteração exclusiva do administrador geral) <input value={editingPixKey} onChange={(event) => setEditingPixKey(event.target.value)} maxLength={200} /></label>
          <label className="checkbox-label"><input type="checkbox" checked={editingPixKeyOwnershipConfirmed} onChange={(event) => setEditingPixKeyOwnershipConfirmed(event.target.checked)} /> Confirmo que a titularidade da nova chave foi conferida.</label>
          <label>Tipo da nova chave <select value={editingPixKeyType} onChange={(event) => setEditingPixKeyType(event.target.value)}><option value="CPF">CPF</option><option value="CNPJ">CNPJ</option><option value="EMAIL">E-mail</option><option value="PHONE">Telefone</option><option value="EVP">Chave aleatória</option></select></label>
          <button type="button" disabled={saving} onClick={() => void saveStoreRules(store.id)}>{saving ? "Salvando…" : "Salvar regras e chave"}</button>
          <button type="button" disabled={saving} onClick={() => { setEditingStoreId(null); setEditingDrawMode("INDIVIDUAL"); setEditingBatchSize(""); setEditingWinners(""); setEditingCouponLimit("100"); setEditingCommissionPercent(""); setEditingPixKey(""); }}>Cancelar</button>
        </div> : <div className="round-actions"><button type="button" onClick={() => { setEditingStoreId(store.id); setEditingDrawMode(store.couponDrawMode); setEditingBatchSize(store.couponDrawMode === "INDIVIDUAL" ? String(store.couponBatchSize ?? "") : ""); setEditingWinners(store.couponDrawMode === "INDIVIDUAL" ? String(store.couponWinnersPerBatch ?? "") : ""); setEditingCouponLimit(String(store.couponLimit)); setEditingCommissionPercent(String(store.commissionRateBasisPoints / 100)); setEditingPixKey(""); setEditingPixKeyType(store.storePixKey?.keyType ?? "CPF"); setEditingPixKeyOwnershipConfirmed(false); }}>Alterar regras</button></div> }
        <p>Status da loja: {store.status === "ACTIVE" ? "Ativa" : store.status === "BLOCKED" ? "Bloqueada" : "Pendente"} · Acessos vinculados: {store._count.users}</p>
         <button type="button" disabled={saving} onClick={() => void changeStoreStatus(store.id, store.status === "ACTIVE" ? "BLOCKED" : "ACTIVE")}>{store.status === "ACTIVE" ? "Bloquear loja" : "Ativar loja"}</button>
      </article>)}
    </div>}
  </section>;
}
