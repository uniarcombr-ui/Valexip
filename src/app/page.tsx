import type { Metadata } from "next";
import { HomepageShowcase } from "@/components/home/homepage-showcase";

export const metadata: Metadata = {
  title: "Meu Vale Pix | Benefícios para lojas e consumidores",
  description: "Conheça as lojas participantes, descubra campanhas e acompanhe seus cupons no Meu Vale Pix.",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export default function HomePage() {
  return <HomepageShowcase />;
}
