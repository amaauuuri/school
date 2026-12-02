export type EmployeePosition =
  | "waiter"
  | "cook"
  | "cashier"
  | "admin"
  | "other";

export type ErpPaymentMethod = "efectivo" | "tarjeta" | "transferencia";

export type OutboxEventType =
  | "sale.completed"
  | "sale.created"
  | "sale.upsert"
  | "product.upsert"
  | "product.delete"
  | "employee.upsert"
  | "employee.attendance"
  | "employee.shift"
  | "inventory.consume";

export type OutboxStatus =
  | "pending"
  | "processing"
  | "retry"
  | "done"
  | "dead";

export interface OutboxEvent<T = unknown> {
  id: string;
  type: OutboxEventType;
  restaurantId: string;
  idempotencyKey: string;
  payload: T;
  status: OutboxStatus;
  attempts: number;
  maxAttempts: number;
  availableAt: string;
  lockedAt?: string;
  lockedBy?: string;
  lastError?: string;
  result?: unknown;
  createdAt: string;
  updatedAt: string;
  processedAt?: string;
}

export interface InventoryLine {
  productExternalId?: string;
  sku?: string;
  quantity: number;
  description?: string;
}

export interface SaleLine {
  externalId: string;
  productExternalId: string;
  sku?: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  priceCents?: number;
  taxRate: number;
  notes?: string;
}

export interface SaleCompletedPayload {
  externalId: string;
  branchId: string;
  currency: "MXN";
  items: SaleLine[];
  inventoryLines: InventoryLine[];
  subtotalCents: number;
  taxCents: number;
  tipCents: number;
  totalCents: number;
  payment: {
    method: ErpPaymentMethod;
    paidAt: string;
  };
  waiter: {
    externalId: string;
    name: string;
  };
  restaurant: {
    externalId: string;
    name?: string;
  };
  closedAt: string;
  source: "servitotal";
}

export interface SalePushResponse {
  orderId: number | string;
  invoiceId: number | string;
  invoiceNumber?: string;
  status?: string;
  duplicate?: boolean;
}

export interface ProductUpsertPayload {
  externalId: string;
  restaurantExternalId: string;
  sku?: string;
  name: string;
  description?: string;
  priceCents: number;
  taxRate: number;
  category: string;
  available: boolean;
  recipe?: InventoryLine[];
}

export interface ProductDeletePayload {
  externalId: string;
  restaurantExternalId: string;
}

export interface ProductPushResponse {
  productId: number | string;
  sku?: string;
  created?: boolean;
  duplicate?: boolean;
}

export interface EmployeeUpsertPayload {
  externalId: string;
  restaurantExternalId: string;
  branchId: string;
  name: string;
  email: string;
  phone?: string;
  position: EmployeePosition;
  status: "active" | "inactive";
}

export interface EmployeePushResponse {
  employeeId: number | string;
  duplicate?: boolean;
}

export interface AttendancePayload {
  employeeExternalId: string;
  branchId: string;
  shiftExternalId: string;
  type: "in" | "out";
  occurredAt: string;
  source: "servitotal";
}

export interface ShiftPayload {
  shiftExternalId: string;
  employeeExternalId: string;
  branchId: string;
  startedAt: string;
  endedAt?: string;
  hours?: number;
  status: "open" | "closed";
}

export interface InventoryConsumePayload {
  externalId: string;
  branchId: string;
  reason: string;
  occurredAt: string;
  lines: InventoryLine[];
}

export interface StockItem {
  externalId: string;
  available: number;
  unit?: string;
}

export interface StockResponse {
  stock: StockItem[];
}

export interface OutboxProcessResult {
  eventId: string;
  type: OutboxEventType;
  ok: boolean;
  skipped?: boolean;
  duplicate?: boolean;
  error?: string;
  result?: unknown;
}

export interface OutboxProcessSummary {
  disabled?: boolean;
  missing?: string[];
  processed: number;
  succeeded: number;
  retried: number;
  dead: number;
  skipped: number;
  results: OutboxProcessResult[];
}

export interface FlushResponse {
  ok: boolean;
  summary?: OutboxProcessSummary;
  error?: string;
}

export interface DispatchOutcome {
  result?: unknown;
  skipped?: boolean;
  duplicate?: boolean;
}

export interface AureusConfig {
  apiUrl: string;
  apiKey: string;
  apiPrefix: string;
  enabled: boolean;
  configured: boolean;
  missing: string[];
  timeoutMs: number;
  branchId: string;
  syncAttendance: boolean;
  syncInventory: boolean;
  stockCacheMs: number;
}
