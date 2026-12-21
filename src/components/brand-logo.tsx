import Image from "next/image";
import Link from "next/link";

type BrandLogoProps = {
  className?: string;
  imageClassName?: string;
  imageStyle?: React.CSSProperties;
  label?: string;
};

/** Logomarca oficial da APE — Assessoria de Promoção e Eventos. */
export function BrandLogo({
  className = "",
  imageClassName = "",
  imageStyle,
  label = "APE — Assessoria de Promoção e Eventos, página inicial",
}: BrandLogoProps) {
  return (
    <Link href="/" className={className} aria-label={label}>
      <Image
        src="/images/brand/logo.png"
        alt="APE — Assessoria de Promoção e Eventos"
        width={190}
        height={45}
        className={imageClassName}
        style={{ width: "190px", height: "auto", display: "block", ...imageStyle }}
        priority
      />
    </Link>
  );
}
