import type { EmployeePosition } from "./integrations/aureus/types";

// ─── Existing operational types ──────────────────────────────────────────────

export type TableStatus = "disponible" | "ocupada" | "por_pagar";

export type MenuCategory = "alimentos" | "bebidas" | "postres";

export type PaymentMethod = "efectivo" | "tarjeta" | "transferencia";

export interface RecipeLine {
  /** SKU del insumo en AureusERP (si aplica). */
  sku?: string;
  /** external_id del producto/insumo en AureusERP. */
  productExternalId?: string;
  quantity: number;
  description?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  available: boolean;
  image?: string;
  /** ID del producto equivalente en AureusERP. */
  aureusProductId?: number;
  /** SKU del producto en AureusERP. */
  sku?: string;
  /** Receta/BOM: insumos que se descuentan por unidad vendida. */
  recipe?: RecipeLine[];
}

export interface OrderLine {
  id: string;
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Table {
  id: string;
  number: number;
  capacity: number;
  status: TableStatus;
  order: OrderLine[];
  openedAt?: string;
}

export interface RestaurantConfig {
  name: string;
  address: string;
  phone: string;
  email: string;
  tableCount: number;
  taxRate: number;
  branchId?: string;
}

export interface DailyReport {
  totalSales: number;
  ordersToday: number;
  averageTicket: number;
  topDishes: { name: string; quantity: number; revenue: number }[];
  salesByHour: { hour: string; amount: number }[];
}

export interface PartnerUser {
  name: string;
  email: string;
  restaurantName: string;
}

// ─── Firestore document types ─────────────────────────────────────────────────

/** Status lifecycle of a comanda/order */
export type OrderStatus = "pendiente" | "cocinando" | "entregado" | "por_pagar" | "pagado";

/** One line item inside a GlobalOrder */
export interface OrderItem {
  platilloId: string;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  notas?: string;
  /** SKU del producto en AureusERP (copiado desde MenuItem). */
  sku?: string;
}

export type AureusSyncStatus =
  | "queued"
  | "processing"
  | "synced"
  | "failed"
  | "dead";

/** Estado de la sincronización de una venta con AureusERP. */
export interface AureusSyncMeta {
  status: AureusSyncStatus;
  eventId: string;
  orderId?: number | string;
  invoiceId?: number | string;
  invoiceNumber?: string;
  syncedAt?: string;
  error?: string;
}

/**
 * `orders_global/{orderId}`
 * Central order document readable by POS web and future mobile apps.
 */
export interface GlobalOrder {
  id: string;
  restaurantId: string;
  mesaNumero: number;
  status: OrderStatus;
  items: OrderItem[];
  totalAmount: number;
  createdAt: string;
  poolStaff: string; // uid of the waiter who took the order
  poolStaffName?: string;
  paymentMethod?: PaymentMethod;
  aureusSync?: AureusSyncMeta;
}

/**
 * `sales_history/{saleId}`
 * Immutable record written when an order is marked 'pagado'.
 */
export interface SaleRecord {
  id: string;
  restaurantId: string;
  mesaNumero: number;
  items: OrderItem[];
  /** Subtotal antes de impuestos (compatibilidad con reportes existentes). */
  totalAmount: number;
  subtotal?: number;
  tax?: number;
  tip?: number;
  total?: number;
  paymentMethod: PaymentMethod;
  closedAt: string;
  poolStaff: string;
  poolStaffName?: string;
  aureusEventId?: string;
}

/**
 * `restaurants/{restaurantId}`
 * Top-level restaurant document.
 */
export interface RestaurantDoc {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  tableCount: number;
  taxRate: number;
  branchId?: string;
  duenoUid: string;
  createdAt: string;
}

/**
 * `staff_shifts/{staffUid}_{YYYY-MM-DD}`
 * Turno diario del empleado; alimenta asistencias/horas en AureusERP.
 */
export interface StaffShift {
  id: string;
  restaurantId: string;
  staffUid: string;
  staffName: string;
  branchId: string;
  position?: EmployeePosition;
  startedAt: string;
  endedAt?: string;
  hours?: number;
  status: "open" | "closed";
  createdAt: string;
  updatedAt?: string;
}
