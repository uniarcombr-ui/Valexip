import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Entrar | Meu Vale Pix",
  description: "Acesse a área administrativa do Meu Vale Pix.",
};

export default function LoginPage() {
  return (
    <main className="auth-layout">
      <SiteHeader />
      <section className="auth-card" aria-label="Entrar no Meu Vale Pix">
        <LoginForm />
        <p className="security-note">Acessos administrativos são criados e gerenciados pelo administrador responsável pela plataforma ou pelo estabelecimento.</p>
      </section>
    </main>
  );
}
