import type { IconName } from "@/components/ui/Icon";

export interface Feature {
  icon: IconName;
  title: string;
  description: string;
}

export const FEATURES: Feature[] = [
  {
    icon: "table",
    title: "Mesas en vivo",
    description: "Disponible, ocupada o por cobrar, sin preguntar al salón.",
  },
  {
    icon: "order",
    title: "Comandas sin papel",
    description: "La orden se guarda al instante y llega lista a caja.",
  },
  {
    icon: "card",
    title: "Cobro con IVA automático",
    description: "Efectivo, tarjeta o transferencia con el 16% ya calculado.",
  },
  {
    icon: "chart",
    title: "Reportes útiles",
    description: "Ventas, propinas y platillos más vendidos por periodo.",
  },
  {
    icon: "menu",
    title: "Menú editable",
    description: "Cambia precios, categorías y disponibilidad en segundos.",
  },
  {
    icon: "users",
    title: "Accesos por rol",
    description: "Cada persona ve solo lo que necesita para trabajar.",
  },
];

export const ROLE_FLOW = [
  {
    icon: "users" as IconName,
    label: "Comensal",
    title: "Carta clara",
    description: "Consulta el menú desde su mesa.",
  },
  {
    icon: "order" as IconName,
    label: "Mesero",
    title: "Comanda rápida",
    description: "Levanta la orden desde el móvil.",
  },
  {
    icon: "card" as IconName,
    label: "Caja",
    title: "Cobro sin errores",
    description: "Cierra la mesa con IVA y propina.",
  },
  {
    icon: "chart" as IconName,
    label: "Dueño",
    title: "Control del negocio",
    description: "Revisa ventas y operación del día.",
  },
];
