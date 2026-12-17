import { authPrisma } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const number = (value: number) => value.toLocaleString("pt-BR");
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export async function AdminBenefitsOverview() {
  const [coupons, winners, pendingPrizes, redeemed, expired, stores, activeStores, fees] = await Promise.all([
    authPrisma.coupon.count(),
    authPrisma.coupon.count({ where: { status: "WINNER" } }),
    authPrisma.coupon.count({
      where: {
        status: "WINNER",
        OR: [
          { payout: { is: null } },
          { payout: { is: { status: { in: ["PENDING", "PROCESSING", "UNKNOWN", "FAILED"] } } } },
        ],
      },
    }),
    authPrisma.coupon.count({ where: { status: "REDEEMED" } }),
    authPrisma.coupon.count({ where: { status: "EXPIRED" } }),
    authPrisma.store.count(),
    authPrisma.store.count({ where: { status: "ACTIVE" } }),
    authPrisma.coupon.aggregate({ _sum: { platformFeeCents: true } }),
  ]);

  const indicators = [
    { label: "Cupons emitidos", value: number(coupons) },
    { label: "Cupons premiados", value: number(winners) },
    { label: "Prêmios pendentes", value: number(pendingPrizes) },
    { label: "Prêmios resgatados", value: number(redeemed) },
    { label: "Cupons expirados", value: number(expired) },
    { label: "Lojas cadastradas", value: number(stores) },
    { label: "Lojas ativas", value: number(activeStores) },
    { label: "Taxas calculadas", value: money(fees._sum.platformFeeCents ?? 0) },
  ];

  return (
    <section className="feature-card" aria-labelledby="admin-benefits-overview-heading">
      <span className="feature-label">Visão geral da plataforma</span>
      <h2 id="admin-benefits-overview-heading">Indicadores gerais</h2>
      <div className="round-options">
        {indicators.map((item) => (
          <article className="round-option" key={item.label}>
            <strong>{item.value}</strong>
            <br />
            {item.label}
          </article>
        ))}
      </div>
      <p className="note-inline">Valores consolidados dos registros atuais. A atualização ocorre ao carregar ou atualizar esta página.</p>
    </section>
  );
}
