import { AreaShell } from "@/components/area-shell";
import { AdminStoreManager } from "@/components/admin/admin-store-manager";
import { AdminSharedCouponDrawConfig } from "@/components/admin/admin-shared-coupon-draw-config";
import { AdminBenefitsOverview } from "@/components/admin/admin-benefits-overview";
import { AdminCouponMonitor } from "@/components/admin/admin-coupon-monitor";
import { requireRole } from "@/lib/auth/require-role";
import { authPrisma } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireRole("ADMIN");
  const sharedConfig = await authPrisma.couponDrawConfig.findUnique({ where: { id: "global" } });

  return (
    <AreaShell title="Administrador Geral" username={user.username} description="Gestão da plataforma APE — Assessoria de Promoção e Eventos.">
      <div className="admin-page-layout">
        <div className="admin-accordion-list">
          <details className="admin-accordion">
            <summary>
              <span>Visão geral da plataforma</span>
              <span className="admin-accordion-description">Indicadores gerais e resumo da operação.</span>
            </summary>
            <div className="admin-accordion-content">
              <AdminBenefitsOverview />
            </div>
          </details>

          <details className="admin-accordion">
            <summary>
              <span>Cupons e premiações</span>
              <span className="admin-accordion-description">Consultar cupons, acompanhar resultados e premiações.</span>
            </summary>
            <div className="admin-accordion-content">
              <AdminCouponMonitor />
            </div>
          </details>

          <details className="admin-accordion">
            <summary>
              <span>Configuração dos lotes compartilhados</span>
              <span className="admin-accordion-description">Definir a quantidade de cupons e ganhadores dos lotes compartilhados.</span>
            </summary>
            <div className="admin-accordion-content">
              <AdminSharedCouponDrawConfig initialConfig={sharedConfig ? { batchSize: sharedConfig.batchSize, winnersPerBatch: sharedConfig.winnersPerBatch, version: sharedConfig.version, updatedAt: sharedConfig.updatedAt.toISOString() } : null} />
            </div>
          </details>

          <details className="admin-accordion">
            <summary>
              <span>Lojas e administradores</span>
              <span className="admin-accordion-description">Cadastrar lojas, gerenciar administradores e ajustar regras operacionais.</span>
            </summary>
            <div className="admin-accordion-content">
              <AdminStoreManager />
            </div>
          </details>
        </div>
      </div>
    </AreaShell>
  );
}
