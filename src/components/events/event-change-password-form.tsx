"use client";

import { useState, type FormEvent } from "react";

export function EventChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/events/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json() as { error?: string; role?: "ADMIN" | "OPERATOR" };
      if (!response.ok || !data.role) {
        setError(data.error ?? "Não foi possível alterar a senha.");
        return;
      }
      window.location.assign(data.role === "ADMIN" ? "/events/admin" : "/events/operator");
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="events-current-password">Senha atual</label>
      <input id="events-current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required maxLength={1024} />
      <label htmlFor="events-new-password">Nova senha</label>
      <input id="events-new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={6} maxLength={1024} />
      {error ? <p role="alert" className="form-error">{error}</p> : null}
      <button type="submit" disabled={loading}>{loading ? "Salvando..." : "Alterar senha"}</button>
    </form>
  );
}
