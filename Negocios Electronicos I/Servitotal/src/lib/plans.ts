export type PlanId = "starter" | "pro" | "enterprise";

export interface Plan {
  key: PlanId;
  name: string;
  price: number;
  amountCents: number;
  description: string;
  tableLimit: number;
  features: string[];
  highlighted?: boolean;
}

export const PLANS: Plan[] = [
  {
    key: "starter",
    name: "Starter",
    price: 499,
    amountCents: 49900,
    description: "Para cafeterías y restaurantes pequeños.",
    tableLimit: 8,
    features: [
      "Menú y categorías ilimitados",
      "Comandas y caja en tiempo real",
      "Reporte del día",
      "Soporte por correo",
    ],
  },
  {
    key: "pro",
    name: "Pro",
    price: 899,
    amountCents: 89900,
    description: "Para restaurantes con varios meseros.",
    tableLimit: 25,
    features: [
      "Cuentas de staff ilimitadas",
      "Reportes por periodo",
      "Gestión de personal",
      "Soporte prioritario",
    ],
    highlighted: true,
  },
  {
    key: "enterprise",
    name: "Enterprise",
    price: 1499,
    amountCents: 149900,
    description: "Para operaciones de alto volumen.",
    tableLimit: 50,
    features: [
      "Panel administrativo completo",
      "Reportes avanzados",
      "Importación CSV/JSON del menú",
      "Acompañamiento inicial",
    ],
  },
];

export function getPlanByKey(raw?: string | null): Plan {
  const value = String(raw ?? "").toLowerCase();
  if (value.includes("enterprise")) return PLANS[2];
  if (value.includes("pro")) return PLANS[1];
  return PLANS[0];
}

export function getPlanTableLimit(raw?: string | null): number {
  return getPlanByKey(raw).tableLimit;
}
