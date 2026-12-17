import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

export const metadata = {
  title: "Termos de uso | Meu Vale Pix",
  description: "Condições gerais de uso da plataforma Meu Vale Pix.",
};

export default function TermsPage() {
  return <main className="page-shell site-page-shell"><SiteHeader /><article className="feature-card terms-page">
    <span className="feature-label">MEU VALE PIX</span>
    <h1>Termos de uso</h1>
    <h2>Plataforma de benefícios</h2>
    <p>O Meu Vale Pix conecta estabelecimentos comerciais e consumidores por meio de cupons promocionais emitidos em compras elegíveis. Cada cupom possui um código e um QR Code próprios para consulta.</p>
    <p>As condições de participação, critérios de apuração, prazos e formas de resgate são os informados no regulamento vigente da campanha e nas informações apresentadas no cupom. O consumidor deve conferir essas condições antes de participar.</p>
    <p>A loja é responsável por registrar corretamente a compra e entregar ao consumidor o comprovante correspondente. A consulta do cupom deve ser feita pelos canais oficiais da plataforma.</p>
    <p>O acesso às áreas administrativas e operacionais é individual e deve ser protegido. Cada estabelecimento responde pela gestão dos usuários e equipamentos vinculados à sua conta.</p>
    <p>Estas condições gerais não substituem o regulamento específico de cada campanha nem a revisão jurídica dos documentos comerciais e legais aplicáveis.</p>
    <p><Link href="/">Voltar para a página inicial</Link></p>
  </article></main>;
}
