import Link from "next/link";
import Image from "next/image";

export function SiteHeader({ linkHome = true, showLogin = false }: { linkHome?: boolean; showLogin?: boolean }) {
  const brand = <span className="site-header-wordmark"><Image src="/APE_Cabecalho_Site_1920x640.png" alt="APE — Assessoria de Promoção e Eventos" width={1920} height={640} className="site-header-scenery-image" priority style={{ width: "190px", height: "auto", display: "block" }} /></span>;

  return (
    <header className="site-header site-header-scenery" aria-label="Cabeçalho APE — Assessoria de Promoção e Eventos">
      {linkHome ? (
        <Link className="site-header-home-link" href="/" aria-label="APE — Assessoria de Promoção e Eventos, página inicial">
          {brand}
        </Link>
      ) : brand}
      {showLogin && (
        <Link className="site-header-login" href="/login" aria-label="Entrar na APE">
          <span>Entrar</span>
        </Link>
      )}
    </header>
  );
}
