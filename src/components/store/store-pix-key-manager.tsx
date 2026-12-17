"use client";

import { useCallback, useEffect, useState } from "react";

type PixKey = {
  keyMasked: string;
  keyType: "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";
  validated: boolean;
  updatedAt: string;
};

const keyTypes = [
  { value: "CPF", label: "CPF" },
  { value: "CNPJ", label: "CNPJ" },
  { value: "EMAIL", label: "E-mail" },
  { value: "PHONE", label: "Telefone" },
  { value: "EVP", label: "Chave aleatória" },
] as const;

export function StorePixKeyManager() {
  const [saved, setSaved] = useState<PixKey | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/store/pix-key", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar a chave Pix.");
      setSaved(body.pixKey as PixKey | null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao consultar a chave Pix.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  return (
    <section className="feature-card" aria-labelledby="store-pix-key-heading">
      <span className="feature-label">Recebimento</span>
      <h2 id="store-pix-key-heading">Chave Pix da loja</h2>
      
      {loading ? <p>Consultando chave cadastrada…</p> : saved ? (
        <div className="round-option">
          <strong>{saved.keyMasked}</strong>
          <p>Tipo: {keyTypes.find((item) => item.value === saved.keyType)?.label ?? saved.keyType}</p>
          <p>Situação: <strong>{saved.validated ? "Titularidade validada" : "Aguardando validação de titularidade"}</strong></p>
          
        </div>
      ) : <p>Nenhuma chave Pix cadastrada.</p>}
      <p className="store-compact-note">Alterações feitas pelo Administrador Geral.</p>
      <div className="form-feedback-slot" aria-live="polite">
        {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
      </div>
    </section>
  );
}
