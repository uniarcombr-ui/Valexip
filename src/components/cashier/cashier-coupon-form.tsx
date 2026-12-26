"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import qrcode from "qrcode-generator";

type IssuedCoupon = {
  code: string;
  storeName: string;
  purchaseAmountCents: number;
  prizeModality: "PIX" | "GOODS";
};

type IssueResponse = {
  coupon?: IssuedCoupon;
  replayed?: boolean;
  error?: string;
};

type AndroidPrinterBridge = {
  imprimirCupomJson?: (json: string, requestId: string) => void;
  imprimirTituloEventoJson?: (json: string, requestId: string) => void;
};

declare global {
  interface Window { AndroidPrinter?: AndroidPrinterBridge; }
}

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function makeIdempotencyKey() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = new Uint8Array(24);
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

function toCents(value: string) {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents >= 100 && cents <= 2_147_483_647 ? cents : null;
}

export function CashierCouponForm({ appMode = false, onScan }: { appMode?: boolean; onScan?: () => void }) {
  const [amount, setAmount] = useState("0,00");
  const [modalities, setModalities] = useState<Array<"PIX" | "GOODS">>([]);
  const [prizeModality, setPrizeModality] = useState<"PIX" | "GOODS">("PIX");
  const [loadingModalities, setLoadingModalities] = useState(true);
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeIdempotencyKey());
  const [coupon, setCoupon] = useState<IssuedCoupon | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printMessage, setPrintMessage] = useState("");

  const couponUrl = coupon && typeof window !== "undefined"
    ? `${window.location.origin}/cupom/${encodeURIComponent(coupon.code)}`
    : "";
  const printRequestIdRef = useRef<string | null>(null);
  const qrDataUrl = useMemo(() => {
    if (!couponUrl) return "";
    const qr = qrcode(0, "M");
    qr.addData(couponUrl);
    qr.make();
    return qr.createDataURL(6, 8);
  }, [couponUrl]);

  const newSale = useCallback(() => {
    setCoupon(null);
    setAmount("0,00");
    setError("");
    setPrintMessage("");
    setIdempotencyKey(makeIdempotencyKey());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/cashier/coupons", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Não foi possível carregar as modalidades da loja.");
        const enabled = (body.modalities ?? []).filter((value: string) => value === "PIX" || value === "GOODS") as Array<"PIX" | "GOODS">;
        if (active) {
          setModalities(enabled);
          setPrizeModality(enabled.includes("PIX") ? "PIX" : "GOODS");
          if (enabled.length === 0) setError("A loja não possui modalidade de prêmio habilitada. Solicite a configuração ao Administrador Geral.");
        }
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Falha ao carregar modalidades."); })
      .finally(() => { if (active) setLoadingModalities(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    function onPrintResult(event: Event) {
      const detail = (event as CustomEvent<{ requestId: string; success: boolean; error?: string }>).detail;
      if (!detail || detail.requestId !== printRequestIdRef.current) return;
      printRequestIdRef.current = null;
      setPrinting(false);
      setPrintMessage(detail.success ? "Cupom impresso." : (detail.error ?? "Falha na impressão."));
      if (detail.success && appMode) window.setTimeout(newSale, 700);
    }
    window.addEventListener("mvp:coupon-print-result", onPrintResult);
    return () => window.removeEventListener("mvp:coupon-print-result", onPrintResult);
  }, [appMode, newSale]);


  function printCoupon(ticket: IssuedCoupon) {
    const bridge = window.AndroidPrinter;
    const requestId = globalThis.crypto.randomUUID();
    if (appMode && bridge?.imprimirCupomJson) {
      printRequestIdRef.current = requestId;
      setPrinting(true);
      setPrintMessage("");
      try {
        bridge.imprimirCupomJson(JSON.stringify({
          code: ticket.code,
          url: `${window.location.origin}/cupom/${encodeURIComponent(ticket.code)}`,
          purchaseAmountCents: ticket.purchaseAmountCents,
          storeName: ticket.storeName,
        }), requestId);
      } catch {
        printRequestIdRef.current = null;
        setPrinting(false);
        setPrintMessage("Não foi possível iniciar a impressão.");
      }
      return;
    }
    if (appMode) {
      setPrintMessage("Impressora Bluetooth indisponível. Verifique a conexão da maquininha.");
      return;
    }
    window.print();
  }

  function formatTerminalAmount(digits: string) {
    const normalized = digits.replace(/\D/g, "").slice(0, 11).replace(/^0+(?=\d)/, "").padStart(3, "0");
    const whole = (normalized.slice(0, -2) || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${whole},${normalized.slice(-2)}`;
  }

  function appendKey(key: string) {
    setAmount((current) => {
      const digits = current.replace(/\D/g, "");
      if (key === "clear") return "0,00";
      if (key === "back") return formatTerminalAmount(digits.slice(0, -1));
      if (!/^\d$/.test(key) || digits.length >= 11) return current;
      return formatTerminalAmount(digits + key);
    });
    setError("");
  }

  async function issue() {
    const purchaseAmountCents = toCents(amount);
    if (!purchaseAmountCents) {
      setError(appMode ? "Valor mínimo: R$ 1,00." : "Informe uma compra de pelo menos R$ 1,00, com até duas casas decimais.");
      return;
    }
    setSubmitting(true);
    setError("");
    setPrintMessage("");
    try {
      const response = await fetch("/api/cashier/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey, purchaseAmountCents, prizeModality }),
      });
      const body = await response.json() as IssueResponse;
      if (!response.ok || !body.coupon) throw new Error(body.error ?? "Não foi possível emitir o cupom.");
      setCoupon(body.coupon);
      if (appMode && window.AndroidPrinter?.imprimirCupomJson) {
        window.setTimeout(() => printCoupon(body.coupon!), 0);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha na emissão. Tente novamente sem alterar a compra.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={`feature-card cashier-coupon-form${appMode ? " cashier-terminal-sale" : ""}${coupon && appMode ? " has-issued-coupon" : ""}`} aria-labelledby="cashier-coupon-heading">
        {!coupon && <h1 id="cashier-coupon-heading">Nova compra</h1>}
      {!coupon ? (
        <>
          {modalities.length > 1 && <label>Modalidade do prêmio<select value={prizeModality} onChange={(event) => setPrizeModality(event.target.value as "PIX" | "GOODS")} disabled={submitting}><option value="PIX">Prêmio Pix</option><option value="GOODS">Prêmio Mercadoria</option></select></label>}
          {modalities.length === 1 && <p className="note-inline">Modalidade: {modalities[0] === "PIX" ? "Prêmio Pix" : "Prêmio Mercadoria"}</p>}
          <div className="cashier-terminal-amount-group">
            <label className="cashier-terminal-amount-label" htmlFor="purchase-amount">Valor da compra (R$)</label>
            <input id="purchase-amount" className="cashier-terminal-amount" type="text" inputMode="none" placeholder="0,00" value={amount} readOnly disabled={submitting} required aria-label="Valor da compra" />
          </div>
          <div className="cashier-terminal-keypad" aria-label="Teclado numérico">
            {["1","2","3","4","5","6","7","8","9","back","0","clear"].map((key) => (
              <button key={key} type="button" className={key === "back" ? "is-utility" : key === "clear" ? "is-utility is-clear" : ""} onClick={() => appendKey(key)} disabled={submitting} aria-label={key === "back" ? "Apagar último dígito" : key === "clear" ? "Limpar valor" : undefined}>
                {key === "back" ? "⌫" : key === "clear" ? "LIMPAR" : key}
              </button>
            ))}
          </div>
          <button className="cashier-terminal-primary" type="button" onClick={() => void issue()} disabled={submitting || loadingModalities || modalities.length === 0 || (toCents(amount) ?? 0) < 100}>{submitting ? "AGUARDE…" : "EMITIR CUPOM"}</button>
          {onScan && <div className="cashier-terminal-scan-area"><button type="button" className="cashier-terminal-scan" onClick={onScan}>LER QR CODE</button></div>}
          {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
        </>
      ) : (
        <>
          <div className="cashier-coupon-ticket">
            <p className="cashier-coupon-ticket-brand"><strong>MEU VALE PIX</strong></p>
            <p className="cashier-coupon-ticket-store">Loja: <strong>{coupon.storeName}</strong></p>
            {!appMode && <p>Valor da compra: <strong>{money(coupon.purchaseAmountCents)}</strong></p>}
            {qrDataUrl && <img src={qrDataUrl} alt={`QR Code do cupom ${coupon.code}`} width="240" height="240" /> }
            <p className="cashier-coupon-ticket-code"><strong>{coupon.code}</strong></p>
            <p className="cashier-coupon-ticket-message">{coupon.prizeModality === "PIX" ? "Este título concorre a Prêmio Pix. Acompanhe o resultado pelo QR Code." : "Este título concorre a Prêmio Mercadoria. Acompanhe o resultado pelo QR Code."}</p>
          </div>
          {printMessage && <p role="status" className="note-inline">{printMessage}</p>}
          <div className="round-actions cashier-coupon-actions">
            <button type="button" onClick={() => printCoupon(coupon)} disabled={printing}>{printing ? "IMPRIMINDO…" : "IMPRIMIR CUPOM"}</button>
            <button type="button" onClick={newSale}>{appMode ? "NOVA COMPRA" : "Nova compra"}</button>
          </div>
        </>
      )}
    </section>
  );
}
