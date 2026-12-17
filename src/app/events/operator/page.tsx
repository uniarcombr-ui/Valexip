import { AreaShell } from "@/components/area-shell";
import { EventOperatorWorkspace } from "@/components/cashier/event-operator-workspace";
import { requireEventRole } from "@/lib/events/require-role";

export const dynamic = "force-dynamic";

export default async function EventsOperatorPage() {
  const user = await requireEventRole("OPERATOR");
  return (
    <AreaShell logoutEndpoint="/api/events/auth/logout" logoutRedirectTo="/events/login" title="Operação de Eventos" username={user.username} compact linkHome={false}>
      <EventOperatorWorkspace />
    </AreaShell>
  );
}
