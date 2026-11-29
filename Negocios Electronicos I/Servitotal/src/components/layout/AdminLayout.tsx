"use client";

import type { ReactNode } from "react";
import { AppShell, type AppNavItem } from "./AppShell";

const NAV_ITEMS: AppNavItem[] = [
  { href: "/admin/menu", label: "Menú", icon: "menu" },
  { href: "/admin/reportes", label: "Reportes", icon: "chart" },
  { href: "/admin/configuracion", label: "Configuración", icon: "settings" },
];

const FOOTER_ITEMS: AppNavItem[] = [
  { href: "/dashboard/mesas", label: "Vista operativa", icon: "table" },
];

interface AdminShellProps {
  children: ReactNode;
  title: string;
  actions?: ReactNode;
}

export function AdminShell({ children, title, actions }: AdminShellProps) {
  return (
    <AppShell
      title={title}
      actions={actions}
      navItems={NAV_ITEMS}
      footerNavItems={FOOTER_ITEMS}
      homeHref="/admin/menu"
      areaLabel="Administración"
      requireAdmin
    >
      {children}
    </AppShell>
  );
}
