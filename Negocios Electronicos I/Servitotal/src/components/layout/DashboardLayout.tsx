"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/AuthContext";
import { AppShell, type AppNavItem } from "./AppShell";

const NAV_ITEMS: AppNavItem[] = [
  { href: "/dashboard/mesas", label: "Mesas", icon: "table" },
  { href: "/dashboard/ordenes", label: "Órdenes", icon: "order" },
  { href: "/dashboard/caja", label: "Caja", icon: "card" },
  { href: "/dashboard/asistencia", label: "Asistencia", icon: "clock" },
];

interface DashboardLayoutProps {
  children: ReactNode;
  title: string;
  actions?: ReactNode;
}

export function DashboardShell({ children, title, actions }: DashboardLayoutProps) {
  const { profile } = useAuth();
  const footerItems: AppNavItem[] =
    profile?.role === "ADMIN"
      ? [{ href: "/admin/menu", label: "Panel admin", icon: "settings" }]
      : [];

  return (
    <AppShell
      title={title}
      actions={actions}
      navItems={NAV_ITEMS}
      footerNavItems={footerItems}
      homeHref="/dashboard/mesas"
      areaLabel="Operación"
      requireAdmin={false}
    >
      {children}
    </AppShell>
  );
}
