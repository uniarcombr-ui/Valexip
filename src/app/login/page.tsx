import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Entrar | APE",
  description: "Acesse a área administrativa da APE — Assessoria de Promoção e Eventos.",
};

export default function LoginPage() {
  return (
    <main className="auth-layout">
      <SiteHeader />
      <section className="auth-card" aria-label="Entrar na APE">
        <LoginForm />
        <p className="security-note">Acessos administrativos são criados e gerenciados pelo administrador responsável pela plataforma ou pelo estabelecimento.</p>
      </section>
    </main>
  );
}
