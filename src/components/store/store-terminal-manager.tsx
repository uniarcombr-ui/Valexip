"use client";

import { useCallback, useEffect, useState } from "react";

type StoreAccess = { id: string; username: string; status: "ACTIVE" | "BLOCKED" | "PENDING" };

export function StoreTerminalManager() {
  const [access, setAccess] = useState<StoreAccess | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/store/terminals", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível carregar o acesso.");
      const current = body.access as StoreAccess | null;
      setAccess(current);
      setUsername(current?.username ?? "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao consultar o acesso.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const url = access ? "/api/store/terminals/" + access.id : "/api/store/terminals";
      const response = await fetch(url, {
        method: access ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível salvar o acesso.");
      setNotice(access ? "Login e senha atualizados. Use os novos dados nas próximas entradas." : "Acesso criado. Use esse mesmo login e senha em todas as maquininhas da loja.");
      setPassword("");
      setEditing(false);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao salvar o acesso.");
    } finally { setSaving(false); }
  }

  return (
    <section className="feature-card" aria-labelledby="store-terminals-heading">
      <span className="feature-label">Acesso</span>
      <h2 id="store-terminals-heading">Login das maquininhas</h2>
      
      {loading ? <p>Carregando acesso…</p> : access ? (
        <div className="round-option">
          <p>Login atual: <strong>{access.username}</strong></p>
          <p>Situação: <strong>{access.status === "ACTIVE" ? "Ativo" : "Indisponível"}</strong></p>
          {!editing && <button type="button" disabled={saving} onClick={() => { setUsername(access.username); setPassword(""); setEditing(true); }}>Alterar login ou senha</button>}
        </div>
      ) : <p>Nenhum acesso operacional foi criado ainda.</p>}
      {(!access || editing) && !loading && (
        <form className="admin-round-create" onSubmit={save}>
          <h3>{access ? "Alterar acesso da loja" : "Criar acesso da loja"}</h3>
          <label>Login
            <input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={24} autoComplete="username" required placeholder="Ex.: minha loja" />
          </label>
          <label>{access ? "Nova senha" : "Senha"}
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} maxLength={1024} autoComplete="new-password" required={!access} placeholder={access ? "Deixe em branco para manter a senha atual" : "Digite a senha"} />
          </label>
          
          <div className="round-actions">
            <button type="submit" disabled={saving || !username.trim() || (!access && password.length < 6) || (password.length > 0 && password.length < 6)}>{saving ? "Salvando…" : access ? "Salvar alterações" : "Criar acesso"}</button>
            {access && <button type="button" disabled={saving} onClick={() => { setEditing(false); setUsername(access.username); setPassword(""); }}>Cancelar</button>}
          </div>
        </form>
      )}
      <div className="form-feedback-slot" aria-live="polite">
        {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
        {notice && <p role="status" className="note-inline form-feedback-success">{notice}</p>}
      </div>
    </section>
  );
}
