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
    default: "APC | Plataforma de Promoções e Eventos",
    template: "%s | APC",
  },
  description: "APC: plataforma integrada de promoções comerciais, Pix Prêmio, eventos e sorteios.",
  applicationName: "APC",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "APC",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "APC",
    images: [{ url: "/images/brand/compartilhamento.png", width: 1024, height: 1024, alt: "APC — Promoções e Eventos" }],
    title: "APC | Plataforma de Promoções e Eventos",
    description: "Promoções comerciais, Pix Prêmio, eventos e sorteios em uma única plataforma.",
  },
  twitter: {
    card: "summary_large_image",
    title: "APC",
    description: "Plataforma integrada de promoções comerciais e eventos.",
    images: ["/images/brand/compartilhamento.png"],
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/images/brand/favicon.png", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/images/brand/favicon.png", sizes: "512x512", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#062B72",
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
