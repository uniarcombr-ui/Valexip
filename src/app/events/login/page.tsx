import { EventLoginForm } from "@/components/events/event-login-form";

export const metadata = {
  title: "APE | Acesso a Eventos e Sorteios",
  description: "Acesso ao módulo de Eventos e Sorteios da APE — Assessoria de Promoção e Eventos.",
};

export default function EventsLoginPage() {
  return (
    <main className="auth-layout">
      <section className="auth-card" aria-label="Acesso ao módulo de Eventos e Sorteios">
        <h1>APE — Eventos e Sorteios</h1>
        <p>Entre com o usuário e a senha cadastrados pelo Administrador Geral.</p>
        <EventLoginForm />
      </section>
    </main>
  );
}
