import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Acesso da maquininha | Meu Vale Pix",
  description: "Acesse a área operacional da maquininha do Meu Vale Pix.",
};

export default function CashierAppLoginPage() {
  return (
    <main className="auth-layout">
      <SiteHeader linkHome={false} />
      <section className="auth-card" aria-label="Entrar na maquininha">
        <p className="eyebrow">Área operacional</p>
        <h1>Acesso da maquininha</h1>
        <p className="auth-description">
          Entre com o usuário e a senha de operador cadastrados pela loja.
        </p>
        <LoginForm allowedRole="CASHIER" cashierApp />
      </section>
    </main>
  );
}
