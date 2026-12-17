import { AreaShell } from "@/components/area-shell";
import { CashierWorkspace } from "@/components/cashier/cashier-workspace";
import { requireRole } from "@/lib/auth/require-role";

export const dynamic = "force-dynamic";

export default async function CashierPage({ searchParams }: { searchParams: Promise<{ app?: string }> }) {
  const params = await searchParams;
  const appMode = params.app === "1";
  const user = await requireRole("CASHIER", { cashierApp: appMode });

  if (appMode) return <CashierWorkspace appMode />;

  return (
    <AreaShell title="Maquininha" username={user.username} compact linkHome={false}>
      <CashierWorkspace />
    </AreaShell>
  );
}
