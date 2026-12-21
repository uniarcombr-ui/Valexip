"use client";

import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";

type PublicEventCoupon = {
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

function statusPresentation(status: PublicEventCoupon["status"]) {
  if (status === "WINNER") return { title: "Cupom premiado", tone: "winner" };
  if (status === "REDEEMED") return { title: "Prêmio resgatado", tone: "completed" };
  if (status === "NOT_WINNER") return { title: "Cupom não premiado", tone: "not-winner" };
  return { title: "Aguardando sorteio", tone: "pending" };
}

export default function PublicEventCouponPage({
  params,
}: {
  params: Promise<{ publicCode: string }>;
}) {
  const [coupon, setCoupon] = useState<PublicEventCoupon | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void params.then(({ publicCode }) =>
      fetch("/api/public/events/coupons/" + encodeURIComponent(publicCode), { cache: "no-store" })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar o cupom.");
          if (active) setCoupon(body.coupon as PublicEventCoupon);
        }),
    ).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível consultar o cupom.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params]);

  const presentation = coupon ? statusPresentation(coupon.status) : null;

  return (
    <main className="page-shell site-page-shell public-coupon-page-shell">
      <header className="site-header site-header-scenery">
        <BrandLogo
          className="site-header-home-link"
          imageClassName="site-header-scenery-image"
          imageStyle={{ width: "220px", height: "auto" }}
        />
      </header>
      <section className="feature-card public-coupon-page" aria-label="Consulta do cupom de evento">
        {loading ? (
          <p className="public-coupon-loading" role="status">Consultando cupom…</p>
        ) : error ? (
          <p role="alert" className="note-inline form-feedback-error">{error}</p>
        ) : coupon && presentation ? (
          <div className={`public-coupon-result is-${presentation.tone}`} aria-live="polite">
            <h2>{presentation.title}</h2>
            <p><strong>Evento:</strong> {coupon.eventName}</p>
            <p><strong>Realização:</strong> {coupon.occurrenceName}</p>
            <p><strong>Prêmio:</strong> {coupon.prizeName}</p>
            <p><strong>Grupo:</strong> {String(coupon.groupNumber).padStart(3, "0")}</p>
            <p><strong>Cupom:</strong> {coupon.code}</p>
            <p><strong>Participação:</strong> {coupon.origin === "FREE" ? "Gratuita" : "Paga"}</p>
            {coupon.groupStatus === "OPEN" ? (
              <p>Participações elegíveis no grupo: {coupon.groupEligibleCount} de {coupon.groupTargetSize}.</p>
            ) : null}
            {coupon.status === "WINNER" && coupon.prizeValueCents !== null ? (
              <p className="public-coupon-prize">Valor declarado do prêmio: <strong>{money(coupon.prizeValueCents)}</strong></p>
            ) : null}
            {coupon.drawnAt ? <p>Sorteio realizado em: {new Date(coupon.drawnAt).toLocaleString("pt-BR")}</p> : null}
          </div>
        ) : null}
      </section>
    </main>
  );
}
