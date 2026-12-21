import type { Metadata } from "next";
import { HomepageShowcase } from "@/components/home/homepage-showcase";

export const metadata: Metadata = {
  title: "APC | Promoções comerciais e eventos",
  description: "Conheça a APC, uma plataforma integrada de promoções comerciais, Pix Prêmio, eventos e sorteios.",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export default function HomePage() {
  return <HomepageShowcase />;
}
