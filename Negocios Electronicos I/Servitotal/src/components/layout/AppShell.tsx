"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useFirestore } from "@/lib/FirestoreContext";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Icon, type IconName } from "@/components/ui/Icon";
import { AuthGuard } from "./AuthGuard";

export interface AppNavItem {
  href: string;
  label: string;
  icon: IconName;
}

interface AppShellProps {
  children: ReactNode;
  title: string;
  actions?: ReactNode;
  navItems: AppNavItem[];
  footerNavItems?: AppNavItem[];
  homeHref: string;
  areaLabel: string;
  requireAdmin: boolean;
}

function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  children,
  title,
  actions,
  navItems,
  footerNavItems = [],
  homeHref,
  areaLabel,
  requireAdmin,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout, profile } = useAuth();
  const { restaurantConfig } = useFirestore();

  const restaurantName =
    restaurantConfig?.name || profile?.restaurantName || "Servitotal";

  async function handleLogout() {
    await logout();
    router.push("/");
  }

  return (
    <AuthGuard requireAdmin={requireAdmin}>
      <a href="#main-content" className="skip-link">
        Saltar al contenido
      </a>
      <div className="dashboard-layout">
        <aside className="dashboard-sidebar">
          <div className="dashboard-sidebar__header">
            <BrandLogo href={homeHref} className="dashboard-sidebar__brand" />
            <div className="dashboard-sidebar__restaurant dashboard-sidebar__label">
              {areaLabel} · {restaurantName}
            </div>
          </div>

          <nav className="dashboard-sidebar__nav" aria-label={`Navegación de ${areaLabel}`}>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`dashboard-sidebar__link ${
                  isActivePath(pathname, item.href) ? "dashboard-sidebar__link--active" : ""
                }`}
                title={item.label}
                aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
              >
                <span className="dashboard-sidebar__link-icon">
                  <Icon name={item.icon} size={18} />
                </span>
                <span className="dashboard-sidebar__link-text">{item.label}</span>
              </Link>
            ))}
          </nav>

          <div className="dashboard-sidebar__footer">
            {footerNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="dashboard-sidebar__link"
                title={item.label}
              >
                <span className="dashboard-sidebar__link-icon">
                  <Icon name={item.icon} size={18} />
                </span>
                <span className="dashboard-sidebar__link-text">{item.label}</span>
              </Link>
            ))}
            <button
              type="button"
              onClick={handleLogout}
              className="dashboard-sidebar__link dashboard-sidebar__logout"
              title="Cerrar sesión"
            >
              <span className="dashboard-sidebar__link-icon">
                <Icon name="logout" size={18} />
              </span>
              <span className="dashboard-sidebar__link-text">Cerrar sesión</span>
            </button>
          </div>
        </aside>

        <nav className="mobile-bottom-nav" aria-label="Navegación móvil">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-nav-item ${
                isActivePath(pathname, item.href) ? "mobile-nav-item--active" : ""
              }`}
              aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
            >
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </Link>
          ))}
          {footerNavItems[0] && (
            <Link href={footerNavItems[0].href} className="mobile-nav-item">
              <Icon name={footerNavItems[0].icon} size={20} />
              <span>{footerNavItems[0].label}</span>
            </Link>
          )}
          <button
            type="button"
            className="mobile-nav-item mobile-nav-item--logout"
            onClick={handleLogout}
          >
            <Icon name="logout" size={20} />
            <span>Salir</span>
          </button>
        </nav>

        <div className="dashboard-main">
          <header className="dashboard-topbar">
            <div className="dashboard-topbar__heading">
              <h1 className="dashboard-topbar__title">{title}</h1>
              <span className="badge badge--neutral dashboard-topbar__badge">
                {restaurantName}
              </span>
            </div>
            {actions && <div className="dashboard-topbar__meta">{actions}</div>}
          </header>
          <main id="main-content" className="dashboard-content">
            {children}
          </main>
        </div>
      </div>
    </AuthGuard>
  );
}
