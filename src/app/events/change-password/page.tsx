import { EventChangePasswordForm } from "@/components/events/event-change-password-form";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const dynamic = "force-dynamic";

export default async function EventsChangePasswordPage() {
  const cookieStore = await cookies();
  const user = await getEventSessionUser(cookieStore.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) redirect("/events/login");
  if (!user.mustChangePassword) redirect(user.role === "ADMIN" ? "/events/admin" : "/events/operator");
  return (
    <main className="auth-layout">
      <section className="auth-card" aria-label="Alterar senha inicial">
        <h1>Defina sua senha</h1>
        <p>Por segurança, altere a senha inicial antes de continuar.</p>
        <EventChangePasswordForm />
      </section>
    </main>
  );
}
