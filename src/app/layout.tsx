import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./ape-theme.css";
import { PreventPullToRefresh } from "@/components/prevent-pull-to-refresh";
import { AndroidBrowserClass } from "@/components/android-browser-class";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const shareImage = "/APE_Perfil_Redes_1080.jpg";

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
    images: [{ url: shareImage, width: 1080, height: 1080, alt: "APE — Assessoria de Promoção e Eventos" }],
    title: "APE | Assessoria de Promoção e Eventos",
    description: "Promoções comerciais, Pix Prêmio, eventos e sorteios em uma única plataforma.",
  },
  twitter: {
    card: "summary_large_image",
    title: "APE",
    description: "Assessoria de Promoção e Eventos — promoções comerciais, Pix Prêmio e sorteios.",
    images: [shareImage],
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/APE_Icone_32.png", sizes: "32x32", type: "image/png" },
      { url: "/APE_Icone_256.png", sizes: "256x256", type: "image/png" },
      { url: "/APE_Icone_512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/APE_Icone_256.png", sizes: "256x256", type: "image/png" }],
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
