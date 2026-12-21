import { AreaShell } from "@/components/area-shell";
import { AdminEventManager } from "@/components/admin/admin-event-manager";
import { requireEventRole } from "@/lib/events/require-role";

export const dynamic = "force-dynamic";

export default async function EventsAdminPage() {
  const user = await requireEventRole("ADMIN");
  return (
    <AreaShell logoutEndpoint="/api/events/auth/logout" logoutRedirectTo="/events/login" title="Administrador Geral" username={user.username} description="Gestão do módulo APC de eventos, prêmios, filas e operadores.">
      <AdminEventManager />
    </AreaShell>
  );
}
