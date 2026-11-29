"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { useAuth } from "@/lib/AuthContext";

const NAV_LINKS = [
  { href: "/", label: "Inicio" },
  { href: "/servicios", label: "Servicios" },
  { href: "/nosotros", label: "Sobre nosotros" },
  { href: "/contacto", label: "Contacto" },
];

export function PublicHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, profile } = useAuth();

  const consoleLink = user
    ? profile?.role === "ADMIN"
      ? "/admin/menu"
      : "/dashboard"
    : "/login";
  const consoleLabel = user ? "Consola" : "Iniciar sesión";

  return (
    <header className="public-header">
      <div className="container public-header__inner">
        <BrandLogo />

        <nav className="public-nav" aria-label="Navegación principal">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`public-nav__link ${
                pathname === link.href ? "public-nav__link--active" : ""
              }`}
              aria-current={pathname === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="public-header__actions">
          <ButtonLink href={consoleLink} variant="primary">
            {consoleLabel}
          </ButtonLink>

          <button
            type="button"
            className="mobile-burger-btn"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-menu"
          >
            {mobileOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      <div
        id="public-mobile-menu"
        className={`public-mobile-drawer ${mobileOpen ? "public-mobile-drawer--open" : ""}`}
      >
        <nav className="public-mobile-nav" aria-label="Navegación móvil">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`public-mobile-nav__link ${
                pathname === link.href ? "public-mobile-nav__link--active" : ""
              }`}
              aria-current={pathname === link.href ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <hr className="public-mobile-nav__divider" />
          <ButtonLink
            href={consoleLink}
            variant="primary"
            block
            onClick={() => setMobileOpen(false)}
          >
            {consoleLabel}
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="container">
        <div className="public-footer__grid">
          <div className="public-footer__brand">
            <BrandLogo inverted />
            <p className="public-footer__description">
              Software operativo para restaurantes pequeños y medianos.
            </p>
          </div>

          <div className="public-footer__col">
            <h4>Producto</h4>
            <Link href="/">Inicio</Link>
            <Link href="/servicios">Servicios</Link>
            <Link href="/nosotros">Sobre nosotros</Link>
            <Link href="/menu/demo">Menú de ejemplo</Link>
          </div>

          <div className="public-footer__col">
            <h4>Cuenta</h4>
            <Link href="/login">Iniciar sesión</Link>
            <Link href="/registro">Crear cuenta</Link>
          </div>

          <div className="public-footer__col">
            <h4>Soporte</h4>
            <a href="mailto:servi.tootal@gmail.com" className="public-footer__mail">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
              </svg>
              servi.tootal@gmail.com
            </a>
            <Link href="/contacto">Contacto</Link>
            <Link href="/privacidad">Aviso de privacidad</Link>

            <div className="public-footer__social">
              <a
                href="https://www.facebook.com/profile.php?id=61592419372462"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
              </a>
              <a
                href="https://instagram.com/servi.tootal"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        <div className="public-footer__bottom">
          <span>© {new Date().getFullYear()} Servitotal. Todos los derechos reservados.</span>
          <span>Proyecto académico · ITP · Negocios Electrónicos I</span>
          <Link href="/creditos" className="public-footer__credit">
            Fotografías vía Unsplash
          </Link>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public-layout">
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <PublicHeader />
      <main id="contenido" className="public-main">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
