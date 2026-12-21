import type { Metadata } from "next";
import { HomepageShowcase } from "@/components/home/homepage-showcase";

export const metadata: Metadata = {
  title: "APE | Assessoria de Promoção e Eventos",
  description: "Conheça a APE — Assessoria de Promoção e Eventos, com soluções integradas de promoções comerciais, Pix Prêmio, eventos e sorteios.",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export default function HomePage() {
  return <HomepageShowcase />;
}
