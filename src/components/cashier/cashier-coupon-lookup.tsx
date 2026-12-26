"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import jsQR from "jsqr";

type CouponLookup = {
  coupon: {
    code: string;
    status: string;
    prizeAmountCents: number | null;
    prizeModality: "PIX" | "GOODS";
    purchaseAmountCents: number;
    batchStatus: string;
    redemptionDeadline: string | null;
  };
};

const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

function couponCodeFromValue(value: string): string | null {
  const cleaned = value.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  const direct = cleaned.replace(/\s+/g, "").match(/^[A-Za-z0-9_-]{24}$/)?.[0];
  if (direct) return direct;
  try {
    const url = new URL(cleaned);
    if (typeof window !== "undefined" && url.origin !== window.location.origin) return null;
    return url.pathname.match(/^\/cupom\/([A-Za-z0-9_-]{24})\/?$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function CashierCouponLookup({ onHome }: { onHome?: () => void } = {}) {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<CouponLookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [delivering, setDelivering] = useState(false);
  const [deliveryReceipt, setDeliveryReceipt] = useState<{ receiptCode: string; amountCents: number } | null>(null);
  const isApk = useSyncExternalStore(
    () => () => undefined,
    () => document.documentElement.classList.contains("is-apk"),
    () => false,
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  function stopScanner() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function lookup(rawValue: string) {
    const normalized = couponCodeFromValue(rawValue);
    if (!normalized) {
      setError("Informe ou leia o QR Code completo de um cupom.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    setDeliveryReceipt(null);
    setResult(null);
    setCode(normalized);
    try {
      const response = await fetch("/api/cashier/coupons/" + encodeURIComponent(normalized), { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível consultar o cupom.");
      setResult(body as CouponLookup);
      setNotice("Consulta realizada. O resgate do prêmio é feito pelo próprio ganhador na página pública do cupom.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao consultar o cupom.");
    } finally {
      setLoading(false);
    }
  }

  async function startScanner() {
    setError("");
    setNotice("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este navegador não permite acessar a câmera. Use um navegador atualizado com HTTPS.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) throw new Error("Leitor de QR Code indisponível.");
      video.srcObject = stream;
      await video.play();
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Não foi possível iniciar a leitura da câmera.");
      let lastScanAt = 0;
      const scan = (now: number) => {
        if (!streamRef.current || !videoRef.current) return;
        if (now - lastScanAt >= 180 && video.videoWidth > 0 && video.videoHeight > 0) {
          lastScanAt = now;
          const width = Math.min(video.videoWidth, 960);
          const height = Math.round(video.videoHeight * width / video.videoWidth);
          canvas.width = width;
          canvas.height = height;
          context.drawImage(video, 0, 0, width, height);
          const scanned = jsQR(context.getImageData(0, 0, width, height).data, width, height, { inversionAttempts: "dontInvert" });
          if (scanned) {
            stopScanner();
            const scannedCode = couponCodeFromValue(scanned.data);
            if (scannedCode) void lookup(scannedCode);
            else setError("QR Code inválido. Aponte para o QR Code de um cupom Meu Vale Pix.");
            return;
          }
        }
        frameRef.current = requestAnimationFrame(scan);
      };
      frameRef.current = requestAnimationFrame(scan);
    } catch (reason) {
      stopScanner();
      const name = reason instanceof DOMException ? reason.name : "";
      setError(name === "NotAllowedError"
        ? "Permita o acesso à câmera nas configurações do navegador."
        : name === "NotFoundError"
          ? "Nenhuma câmera foi encontrada neste aparelho."
          : "Não foi possível acessar a câmera. Verifique a permissão e tente novamente.");
    }
  }


  async function confirmGoodsDelivery() {
    if (!result || result.coupon.prizeModality !== "GOODS" || result.coupon.status !== "WINNER") return;
    if (!window.confirm("Confirma que a mercadoria deste prêmio já foi entregue integralmente ao ganhador? O crédito será lançado na carteira da loja.")) return;
    setDelivering(true);
    setError("");
    setNotice("");
    try {
      const cryptoApi = globalThis.crypto;
      const idempotencyKey = typeof cryptoApi.randomUUID === "function"
        ? cryptoApi.randomUUID()
        : Array.from(cryptoApi.getRandomValues(new Uint8Array(24)), (value) => value.toString(16).padStart(2, "0")).join("");
      const response = await fetch("/api/cashier/coupons/" + encodeURIComponent(result.coupon.code) + "/delivery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idempotencyKey }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível confirmar a entrega.");
      const confirmedReceipt = { receiptCode: body.delivery.receiptCode, amountCents: body.delivery.amountCents };
      await lookup(result.coupon.code);
      setDeliveryReceipt(confirmedReceipt);
      setNotice(body.message ?? "Entrega confirmada.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao confirmar a entrega.");
    } finally {
      setDelivering(false);
    }
  }

  function statusLabel(coupon: CouponLookup["coupon"]) {
    if (coupon.status === "ACTIVE" && coupon.batchStatus === "DRAWN") return "Cupom não premiado";
    const labels: Record<string, string> = {
      ACTIVE: "Aguardando sorteio",
      WINNER: "Premiado",
      REDEEMED: "Resgatado",
      EXPIRED: "Expirado",
      STORE_CLAIMABLE: "Prêmio abandonado disponível para a loja",
      STORE_REDEEMED: "Prêmio abandonado resgatado pela loja",
    };
    return labels[coupon.status] ?? coupon.status;
  }

  return (
    <>
      {onHome && (
        <div className="cashier-coupon-lookup-backbar">
          <button type="button" className="cashier-terminal-back" onClick={onHome} aria-label="Voltar para a tela anterior">
            <span aria-hidden="true">←</span> VOLTAR
          </button>
        </div>
      )}
      <section className={`feature-card cashier-coupon-lookup${isApk ? " cashier-terminal-lookup" : ""}`} aria-labelledby="cashier-coupon-lookup-heading">
        {!isApk && <span className="feature-label">Consulta de cupons</span>}
        <h2 id="cashier-coupon-lookup-heading">{isApk ? "Consultar cupom" : "Ler QR Code e consultar cupom"}</h2>
        {!isApk && <p className="cashier-coupon-lookup-description">Consulte a situação do cupom. O ganhador solicita o prêmio diretamente pelo próprio celular, na página pública do cupom, informando sua chave Pix.</p>}
        <div className="cashier-qr-scanner">
          <div className="cashier-qr-camera" hidden={!scanning}>
            <video ref={videoRef} muted playsInline aria-label="Câmera para leitura do QR Code do cupom" />
            <p>Aponte a câmera para o QR Code do cupom.</p>
            <button type="button" className="cashier-qr-cancel" onClick={stopScanner}>Cancelar leitura</button>
          </div>
          {!scanning && <button type="button" className="cashier-qr-start" onClick={() => void startScanner()} disabled={loading}>
            {loading ? "Consultando cupom…" : "Ler QR Code"}
          </button>}
          <canvas ref={canvasRef} className="cashier-qr-canvas" aria-hidden="true" />
        </div>
        {!isApk && <form className="admin-round-create" onSubmit={(event) => { event.preventDefault(); void lookup(code); }}>
          <label htmlFor="cashier-coupon-code">Ou digite o código do cupom</label>
          <input id="cashier-coupon-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={512} autoComplete="off" inputMode="text" />
          <button type="submit" disabled={loading || !couponCodeFromValue(code)}>{loading ? "Consultando…" : "Consultar cupom"}</button>
        </form>}
        {error && <p role="alert" className="note-inline form-feedback-error">{error}</p>}
        {notice && <p role="status" className="note-inline">{notice}</p>}
        {result && <article className="cashier-coupon-summary">
          <strong>{statusLabel(result.coupon)}</strong>
          <p>Cupom: <strong>{result.coupon.code}</strong></p>
          {result.coupon.status === "WINNER" && <p>Modalidade: <strong>{result.coupon.prizeModality === "PIX" ? "Prêmio Pix" : "Prêmio Mercadoria"}</strong></p>}
          {result.coupon.status === "WINNER" && result.coupon.prizeModality === "PIX" && <p>Valor do prêmio: <strong>{result.coupon.prizeAmountCents === null ? "A calcular" : money(result.coupon.prizeAmountCents)}</strong></p>}
          {result.coupon.status === "WINNER" && result.coupon.prizeModality === "PIX" && <p>O ganhador deve abrir o QR Code no próprio celular e solicitar o pagamento na página pública. A maquininha não realiza saque nem transferência de prêmio.</p>}
          {result.coupon.status === "WINNER" && result.coupon.prizeModality === "GOODS" && <><p>O ganhador deve receber a mercadoria na loja de origem. Confirme somente depois de entregar o produto integralmente. O valor será creditado na carteira da loja, sem transferência Pix imediata.</p>{result.coupon.redemptionDeadline && <p>Prazo para entrega: <strong>{new Date(result.coupon.redemptionDeadline).toLocaleString("pt-BR")}</strong></p>}<button type="button" disabled={delivering || loading} onClick={() => void confirmGoodsDelivery()}>{delivering ? "Registrando entrega…" : "Confirmar entrega da mercadoria"}</button></>}
          {deliveryReceipt && <p role="status">Comprovante {deliveryReceipt.receiptCode} · Crédito {money(deliveryReceipt.amountCents)}</p>}
        </article>}
      </section>
    </>
  );
}
