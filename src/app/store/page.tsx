import { AreaShell } from "@/components/area-shell";
import { StorePixKeyManager } from "@/components/store/store-pix-key-manager";
import { StoreBillingManager } from "@/components/store/store-billing-manager";
import { StoreTerminalManager } from "@/components/store/store-terminal-manager";
import { StoreExpiredCouponClaims } from "@/components/store/store-expired-coupon-claims";
import { StoreCouponHistory } from "@/components/store/store-coupon-history";
import { requireRole } from "@/lib/auth/require-role";
import { authPrisma } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function StorePage() {
  const user = await requireRole("STORE_ADMIN");
  const store = await authPrisma.store.findUnique({
    where: { adminUserId: user.id },
    select: {
      id: true, name: true, status: true, couponLimit: true,
      _count: { select: { users: true } },
    },
  });
  const queue = store
    ? await authPrisma.couponQueueState.findUnique({ where: { id: store.id } })
    : null;
  const activeGroup = queue?.currentBatchId
    ? await authPrisma.couponBatch.findUnique({
        where: { id: queue.currentBatchId },
        select: { sequenceNumber: true, batchSize: true, winnersPerBatch: true, ruleVersion: true, status: true },
      })
    : null;
  const storeStatus = store?.status === "ACTIVE" ? "Ativa" : store?.status === "BLOCKED" ? "Bloqueada" : "Pendente";

  return (
    <AreaShell title="Administrador da Loja" username={user.username}>
      <div className="admin-page-layout store-admin-page">
        <header className="store-dashboard-top">
          <div>
            <span className="store-dashboard-eyebrow">PAINEL DA LOJA</span>
            <h1>{store?.name ?? "Loja"}</h1>
          </div>
          {store && <span className={`store-status-pill ${store.status === "ACTIVE" ? "is-active" : "is-inactive"}`}>{storeStatus}</span>}
        </header>

        {!store ? (
          <section className="feature-card"><p role="alert">Loja não encontrada. Contate o administrador da plataforma.</p></section>
        ) : (
          <div className="admin-accordion-list">
            <details className="admin-accordion">
              <summary>
                <span>Dados da loja</span>
                <span className="admin-accordion-description">Conta e limite de cupons</span>
              </summary>
              <div className="admin-accordion-content">
                <div className="store-summary-grid">
                  <article className="store-summary-tile"><span>Conta administrativa</span><strong>{user.username}</strong></article>
                  <article className="store-summary-tile"><span>Limite por ciclo</span><strong>{store.couponLimit} cupons</strong></article>
                  <article className="store-summary-tile"><span>Logins operacionais</span><strong>1 compartilhado</strong></article>
                </div>
              </div>
            </details>

            <details className="admin-accordion">
              <summary>
                <span>Grupo de cupons</span>
                <span className="admin-accordion-description">{activeGroup ? `Grupo #${activeGroup.sequenceNumber} · ${queue?.currentBatchCount ?? 0}/${activeGroup.batchSize} compras` : "Acompanhar o andamento do grupo"}</span>
              </summary>
              <div className="admin-accordion-content">
                {activeGroup && queue ? (
                  <div className="store-summary-grid">
                    <article className="store-summary-tile"><span>Grupo atual</span><strong>#{activeGroup.sequenceNumber}</strong></article>
                    <article className="store-summary-tile"><span>Compras acumuladas</span><strong>{queue.currentBatchCount}/{activeGroup.batchSize}</strong></article>
                    <article className="store-summary-tile"><span>Ganhadores ao fechar</span><strong>{activeGroup.winnersPerBatch}</strong></article>
                  </div>
                ) : <p className="store-compact-note">O grupo será criado após a primeira emissão de cupom.</p>}
              </div>
            </details>

            {store.status === "ACTIVE" && <>
              <details className="admin-accordion">
                <summary><span>Financeiro</span><span className="admin-accordion-description">Cobranças e pagamentos Pix</span></summary>
                <div className="admin-accordion-content"><StoreBillingManager /></div>
              </details>
              <details className="admin-accordion">
                <summary><span>Login das maquininhas</span><span className="admin-accordion-description">Acesso operacional da loja</span></summary>
                <div className="admin-accordion-content"><StoreTerminalManager /></div>
              </details>
              <details className="admin-accordion">
                <summary><span>Chave Pix</span><span className="admin-accordion-description">Dados para recebimento</span></summary>
                <div className="admin-accordion-content"><StorePixKeyManager /></div>
              </details>
              <details className="admin-accordion">
                <summary><span>Histórico de cupons</span><span className="admin-accordion-description">Consultar cupons e resgates</span></summary>
                <div className="admin-accordion-content"><StoreCouponHistory /></div>
              </details>
              <details className="admin-accordion">
                <summary><span>Prêmios da loja</span><span className="admin-accordion-description">Prêmios disponíveis para saque</span></summary>
                <div className="admin-accordion-content"><StoreExpiredCouponClaims /></div>
              </details>
            </>}
          </div>
        )}
      </div>
    </AreaShell>
  );
}
