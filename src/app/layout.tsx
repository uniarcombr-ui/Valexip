import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PreventPullToRefresh } from "@/components/prevent-pull-to-refresh";
import { AndroidBrowserClass } from "@/components/android-browser-class";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  title: {
    default: "APE | Assessoria de Promoção e Eventos",
    template: "%s | APE",
  },
  description: "APE — Assessoria de Promoção e Eventos. Plataforma integrada de promoções comerciais, Pix Prêmio, eventos e sorteios.",
  applicationName: "APE",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "APE",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "APE",
    images: [{ url: "/images/brand/compartilhamento.png", width: 1024, height: 1024, alt: "APE — Assessoria de Promoção e Eventos" }],
    title: "APE | Assessoria de Promoção e Eventos",
    description: "Promoções comerciais, Pix Prêmio, eventos e sorteios em uma única plataforma.",
  },
  twitter: {
    card: "summary_large_image",
    title: "APE",
    description: "Assessoria de Promoção e Eventos — promoções comerciais, Pix Prêmio e sorteios.",
    images: ["/images/brand/compartilhamento.png"],
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/images/brand/ape-icon.svg", sizes: "any", type: "image/svg+xml" }],
    apple: [{ url: "/images/brand/ape-icon.svg", sizes: "any", type: "image/svg+xml" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#073fbd",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body><AndroidBrowserClass /><PreventPullToRefresh />{children}</body>
    </html>
  );
}
