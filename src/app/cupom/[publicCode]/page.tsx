"use client";

import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";

type PublicCoupon = {
  code: string;
  prizeAmountCents: number | null;
  prizeModality: "PIX" | "GOODS";
  status: "ACTIVE" | "WINNER" | "REDEEMED" | "EXPIRED" | "STORE_CLAIMABLE" | "STORE_REDEEMED";
  redemptionDeadline: string | null;
  batchStatus: "OPEN" | "DRAWN";
};

type PixKeyType = "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function statusFor(coupon: PublicCoupon) {
  if (coupon.status === "WINNER" || coupon.status === "REDEEMED"
    || coupon.status === "EXPIRED" || coupon.status === "STORE_CLAIMABLE"
    || coupon.status === "STORE_REDEEMED") {
    return { title: "Bilhete premiado", tone: "winner" };
  }
  if (coupon.batchStatus === "OPEN") {
    return { title: "Aguardando sorteio", tone: "pending" };
  }
  return { title: "Bilhete não premiado", tone: "not-winner" };
}

export default function PublicCouponPage({ params }: { params: Promise<{ publicCode: string }> }) {
  const [coupon, setCoupon] = useState<PublicCoupon | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pixKey, setPixKey] = useState("");
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>("CPF");
  const [submitting, setSubmitting] = useState(false);
  const [payoutMessage, setPayoutMessage] = useState("");
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setCurrentTime(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    void params.then(({ publicCode }) => {
      if (!active) return;
      return fetch("/api/public/coupons/" + encodeURIComponent(publicCode), { cache: "no-store" })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar o cupom.");
          if (active) setCoupon(body.coupon as PublicCoupon);
        });
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível consultar o cupom.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params]);

  async function requestPrizePix(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!coupon || submitting) return;
    setSubmitting(true);
    setPayoutMessage("");
    try {
      const response = await fetch("/api/public/coupons/" + encodeURIComponent(coupon.code) + "/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pixKey, pixKeyType }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível solicitar o Pix.");
      setPayoutMessage(body.message ?? "Solicitação registrada. Aguarde a confirmação do Pix.");
    } catch (reason) {
      setPayoutMessage(reason instanceof Error ? reason.message : "Não foi possível solicitar o Pix.");
    } finally {
      setSubmitting(false);
    }
  }

  const result = coupon ? statusFor(coupon) : null;
  const canRedeem = coupon?.status === "WINNER"
    && Boolean(coupon.redemptionDeadline)
    && currentTime !== null
    && currentTime < new Date(coupon.redemptionDeadline!).getTime();

  return (
    <main className="page-shell site-page-shell public-coupon-page-shell">
      <header className="site-header site-header-scenery">
        <BrandLogo
          className="site-header-home-link"
          imageClassName="site-header-scenery-image"
          imageStyle={{ width: "220px", height: "auto" }}
        />
      </header>
      <section className="feature-card public-coupon-page" aria-label="Consulta do bilhete">
        {loading ? (
          <p className="public-coupon-loading" role="status">Consultando cupom…</p>
        ) : error ? (
          <p role="alert" className="note-inline form-feedback-error">{error}</p>
        ) : coupon && result ? (
          <div className={`public-coupon-result is-${result.tone}`} aria-live="polite">
            <h2>{result.title}</h2>
            {result.tone === "winner" && coupon.prizeModality === "GOODS" && (
              <p>Este título corresponde a <strong>Prêmio Mercadoria</strong>. Para receber, o ganhador deve comparecer à loja de origem dentro do prazo, apresentar este QR Code e receber o produto. Não informe chave Pix nesta página.</p>
            )}
            {result.tone === "winner" && coupon.prizeModality === "PIX" && coupon.prizeAmountCents !== null && (
              <p className="public-coupon-prize">
                Valor do prêmio: <strong>{money(coupon.prizeAmountCents)}</strong>
              </p>
            )}
            {canRedeem && coupon.prizeModality === "PIX" && (
              <form className="admin-round-create public-coupon-pix-form" onSubmit={requestPrizePix}>
                <label>Tipo da chave Pix
                  <select value={pixKeyType} onChange={(event) => setPixKeyType(event.target.value as PixKeyType)} required>
                    <option value="CPF">CPF</option>
                    <option value="CNPJ">CNPJ</option>
                    <option value="EMAIL">E-mail</option>
                    <option value="PHONE">Telefone</option>
                    <option value="EVP">Chave aleatória</option>
                  </select>
                </label>
                <label>Sua chave Pix
                  <input value={pixKey} onChange={(event) => setPixKey(event.target.value)} autoComplete="off" required minLength={3} maxLength={200} placeholder="Digite sua chave Pix" />
                </label>
                <div className="round-actions">
                  <button type="submit" disabled={submitting || !pixKey.trim()}>{submitting ? "ENVIANDO…" : "RECEBER PRÊMIO VIA PIX"}</button>
                </div>
              </form>
            )}
            {canRedeem && coupon.prizeModality === "GOODS" && <p>Prazo para resgate: <strong>{new Date(coupon.redemptionDeadline!).toLocaleString("pt-BR")}</strong></p>}
            {payoutMessage && <p className="note-inline" role="status">{payoutMessage}</p>}
          </div>
        ) : null}
      </section>
    </main>
  );
}
