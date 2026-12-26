"use client";

import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";

type PublicCapitalizationTitle = {
  code: string;
  origin: "PAID" | "FREE";
  status: "WAITING_DRAW" | "WINNER" | "NOT_WINNER" | "REDEEMED";
  eventName: string;
  occurrenceName: string;
  prizeName: string;
  prizeType: string;
  prizeValueCents: number | null;
  groupNumber: number;
  groupStatus: "OPEN" | "DRAWN" | "CLOSED";
  groupEligibleCount: number;
  groupTargetSize: number;
  issuedAt: string;
  eligibleAt: string | null;
  drawnAt: string | null;
};

const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function statusPresentation(status: PublicCapitalizationTitle["status"]) {
  if (status === "WINNER") return { title: "Título de Capitalização contemplado", tone: "winner" };
  if (status === "REDEEMED") return { title: "Prêmio resgatado", tone: "completed" };
  if (status === "NOT_WINNER") return { title: "Título de Capitalização não contemplado", tone: "not-winner" };
  return { title: "Aguardando sorteio", tone: "pending" };
}

export default function PublicCapitalizationTitlePage({
  params,
}: {
  params: Promise<{ publicCode: string }>;
}) {
  const [capitalizationTitle, setCapitalizationTitle] = useState<PublicCapitalizationTitle | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void params.then(({ publicCode }) =>
      fetch("/api/public/events/coupons/" + encodeURIComponent(publicCode), { cache: "no-store" })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar o título de capitalização.");
          if (active) setCapitalizationTitle(body.coupon as PublicCapitalizationTitle);
        }),
    ).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível consultar o título de capitalização.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params]);

  const presentation = capitalizationTitle ? statusPresentation(capitalizationTitle.status) : null;

  return (
    <main className="page-shell site-page-shell public-coupon-page-shell">
      <header className="site-header site-header-scenery">
        <BrandLogo
          className="site-header-home-link"
          imageClassName="site-header-scenery-image"
          imageStyle={{ width: "220px", height: "auto" }}
        />
      </header>
      <section className="feature-card public-coupon-page" aria-label="Consulta do Título de Capitalização de evento">
        {loading ? (
          <p className="public-coupon-loading" role="status">Consultando Título de Capitalização…</p>
        ) : error ? (
          <p role="alert" className="note-inline form-feedback-error">{error}</p>
        ) : capitalizationTitle && presentation ? (
          <div className={`public-coupon-result is-${presentation.tone}`} aria-live="polite">
            <h2>{presentation.title}</h2>
            <p><strong>Evento:</strong> {capitalizationTitle.eventName}</p>
            <p><strong>Realização:</strong> {capitalizationTitle.occurrenceName}</p>
            <p><strong>Prêmio:</strong> {capitalizationTitle.prizeName}</p>
            <p><strong>Nº do grupo:</strong> {String(capitalizationTitle.groupNumber).padStart(3, "0")}</p>
            <p><strong>Código de consulta:</strong> {capitalizationTitle.code}</p>
            <p><strong>Participação:</strong> {capitalizationTitle.origin === "FREE" ? "Gratuita" : "Paga"}</p>
            {capitalizationTitle.groupStatus === "OPEN" ? (
              <p>Participações elegíveis no grupo: {capitalizationTitle.groupEligibleCount} de {capitalizationTitle.groupTargetSize}.</p>
            ) : null}
            {capitalizationTitle.status === "WINNER" && capitalizationTitle.prizeValueCents !== null ? (
              <p className="public-coupon-prize">Valor declarado do prêmio: <strong>{money(capitalizationTitle.prizeValueCents)}</strong></p>
            ) : null}
            {capitalizationTitle.drawnAt ? <p>Sorteio realizado em: {new Date(capitalizationTitle.drawnAt).toLocaleString("pt-BR")}</p> : null}
          </div>
        ) : null}
      </section>
    </main>
  );
}
