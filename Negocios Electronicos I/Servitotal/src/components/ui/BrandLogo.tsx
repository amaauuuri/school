import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  inverted?: boolean;
  withText?: boolean;
  className?: string;
}

function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`brand-logo__mark ${className}`.trim()}
      viewBox="0 0 40 40"
      role="img"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="40" height="40" rx="11" fill="#1a1a2e" />
      <circle
        cx="20"
        cy="21"
        r="10.5"
        fill="none"
        stroke="#e85d04"
        strokeWidth="3"
      />
      <path
        d="M14.5 21.5 18.5 25.5 26 16.5"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="29.5" cy="11.5" r="2.4" fill="#f48c06" />
    </svg>
  );
}

export function BrandLogo({
  href = "/",
  inverted = false,
  withText = true,
  className = "",
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      className={`public-header__logo brand-logo ${
        inverted ? "brand-logo--inverted" : ""
      } ${className}`.trim()}
      aria-label="Servitotal"
    >
      <BrandMark />
      {withText && (
        <span className="brand-logo__word" aria-hidden="true">
          <span className="brand-logo__word-base">servi</span>
          <span className="brand-logo__word-accent">total</span>
        </span>
      )}
    </Link>
  );
}
