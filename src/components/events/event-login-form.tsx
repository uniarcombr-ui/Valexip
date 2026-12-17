"use client";

import { useState, type FormEvent } from "react";

export function EventLoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/events/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json() as { error?: string; role?: "ADMIN" | "OPERATOR"; mustChangePassword?: boolean };
      if (!response.ok || !data.role) {
        setError(data.error ?? "Não foi possível entrar.");
        return;
      }
      window.location.assign(data.mustChangePassword ? "/events/change-password" : data.role === "ADMIN" ? "/events/admin" : "/events/operator");
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="events-username">Usuário</label>
      <input id="events-username" name="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required maxLength={100} />
      <label htmlFor="events-password">Senha</label>
      <input id="events-password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={1024} />
      {error ? <p role="alert" className="form-error">{error}</p> : null}
      <button type="submit" disabled={loading}>{loading ? "Entrando..." : "Entrar na plataforma de eventos"}</button>
    </form>
  );
}
