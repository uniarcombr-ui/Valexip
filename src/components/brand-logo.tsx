import Image from "next/image";
import Link from "next/link";

type BrandLogoProps = {
  className?: string;
  imageClassName?: string;
  imageStyle?: React.CSSProperties;
  label?: string;
};

/** Wordmark oficial do Meu Vale Pix. */
export function BrandLogo({
  className = "",
  imageClassName = "",
  imageStyle,
  label = "Meu Vale Pix — página inicial",
}: BrandLogoProps) {
  return (
    <Link href="/" className={className} aria-label={label}>
      <Image
        src="/images/brand/logo.png"
        alt="Meu Vale Pix"
        width={190}
        height={45}
        className={imageClassName}
        style={{ width: "190px", height: "auto", display: "block", ...imageStyle }}
        priority
      />
    </Link>
  );
}
