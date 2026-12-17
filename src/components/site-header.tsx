import Link from "next/link";
import Image from "next/image";

export function SiteHeader({ linkHome = true, showLogin = false }: { linkHome?: boolean; showLogin?: boolean }) {
  const brand = <span className="site-header-wordmark"><Image src="/images/brand/logo.png" alt="Meu Vale Pix" width={190} height={45} className="site-header-scenery-image" priority style={{ width: "190px", height: "auto", display: "block" }} /></span>;

  return (
    <header className="site-header site-header-scenery" aria-label="Cabeçalho Meu Vale Pix">
      {linkHome ? (
        <Link className="site-header-home-link" href="/" aria-label="Meu Vale Pix — página inicial">
          {brand}
        </Link>
      ) : brand}
      {showLogin && (
        <Link className="site-header-login" href="/login" aria-label="Entrar no Meu Vale Pix">
          <span>Entrar</span>
        </Link>
      )}
    </header>
  );
}
