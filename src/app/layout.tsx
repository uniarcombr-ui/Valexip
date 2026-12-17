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
    default: "Meu Vale Pix | Plataforma de Benefícios",
    template: "%s | Meu Vale Pix",
  },
  description: "Plataforma de cupons promocionais com QR Code para estabelecimentos comerciais e consumidores.",
  applicationName: "Meu Vale Pix",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Meu Vale Pix",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Meu Vale Pix",
    images: [{ url: "/images/brand/compartilhamento.png", width: 1024, height: 1024, alt: "Meu Vale Pix — Plataforma de Benefícios" }],
    title: "Meu Vale Pix | Plataforma de Benefícios",
    description: "Cupons promocionais com QR Code para lojas e consumidores.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Meu Vale Pix",
    description: "Plataforma de Benefícios para estabelecimentos comerciais.",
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
