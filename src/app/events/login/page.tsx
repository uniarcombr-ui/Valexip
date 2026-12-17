import { EventLoginForm } from "@/components/events/event-login-form";

export const metadata = {
  title: "Acesso | Plataforma de Eventos",
  description: "Acesso independente à plataforma de eventos e sorteios.",
};

export default function EventsLoginPage() {
  return (
    <main className="auth-layout">
      <section className="auth-card" aria-label="Acesso à plataforma de eventos">
        <h1>Plataforma de Eventos</h1>
        <p>Entre com o usuário e a senha cadastrados pelo Administrador Geral.</p>
        <EventLoginForm />
      </section>
    </main>
  );
}
