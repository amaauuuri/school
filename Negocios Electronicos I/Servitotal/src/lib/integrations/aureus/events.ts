import type {
  GlobalOrder,
  MenuItem,
  PaymentMethod,
  StaffShift,
} from "@/lib/types";
import {
  createEventId,
  productExternalId,
  roundMoney,
  toCents,
} from "./ids";
import type {
  AttendancePayload,
  EmployeePosition,
  EmployeeUpsertPayload,
  InventoryConsumePayload,
  InventoryLine,
  OutboxEvent,
  OutboxEventType,
  ProductDeletePayload,
  ProductUpsertPayload,
  SaleCompletedPayload,
  SaleLine,
  ShiftPayload,
} from "./types";

const DEFAULT_MAX_ATTEMPTS = 6;
const SALE_MAX_ATTEMPTS = 10;

interface CreateEventArgs<T> {
  id: string;
  type: OutboxEventType;
  restaurantId: string;
  idempotencyKey: string;
  payload: T;
  maxAttempts?: number;
}

function createOutboxEvent<T>(args: CreateEventArgs<T>): OutboxEvent<T> {
  const now = new Date().toISOString();
  return {
    id: args.id,
    type: args.type,
    restaurantId: args.restaurantId,
    idempotencyKey: args.idempotencyKey,
    payload: args.payload,
    status: "pending",
    attempts: 0,
    maxAttempts: args.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
    availableAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function buildInventoryLines(
  restaurantId: string,
  order: GlobalOrder,
  menu: MenuItem[]
): InventoryLine[] {
  const menuById = new Map(menu.map((item) => [item.id, item]));
  const lines: InventoryLine[] = [];

  for (const orderItem of order.items) {
    const menuItem = menuById.get(orderItem.platilloId);
    const recipe = menuItem?.recipe ?? [];

    if (recipe.length > 0) {
      for (const recipeLine of recipe) {
        if (!recipeLine.productExternalId && !recipeLine.sku) continue;
        const quantity = Number(recipeLine.quantity) * orderItem.cantidad;
        if (!Number.isFinite(quantity) || quantity <= 0) continue;
        const description = recipeLine.description ?? menuItem?.name;
        lines.push({
          ...(recipeLine.productExternalId
            ? { productExternalId: recipeLine.productExternalId }
            : {}),
          ...(recipeLine.sku ? { sku: recipeLine.sku } : {}),
          quantity,
          ...(description ? { description } : {}),
        });
      }
      continue;
    }

    lines.push({
      productExternalId: productExternalId(restaurantId, orderItem.platilloId),
      quantity: orderItem.cantidad,
      description: orderItem.nombre,
    });
  }

  return lines;
}

export function buildSaleCompletedEvent(args: {
  order: GlobalOrder;
  paymentMethod: PaymentMethod;
  tipAmount: number;
  taxRate: number;
  menu: MenuItem[];
  restaurant?: { name?: string; branchId?: string } | null;
}): OutboxEvent<SaleCompletedPayload> {
  const { order, paymentMethod, menu, restaurant } = args;
  const taxRate = Number.isFinite(args.taxRate) ? args.taxRate : 0.16;
  const tipAmount = Math.max(0, Number(args.tipAmount) || 0);

  const subtotal = roundMoney(order.totalAmount);
  const tax = roundMoney(subtotal * taxRate);
  const total = roundMoney(subtotal + tax + tipAmount);

  const menuById = new Map(menu.map((item) => [item.id, item]));

  const items: SaleLine[] = order.items.map((item) => {
    const menuItem = menuById.get(item.platilloId);
    const unitPriceCents = toCents(item.precioUnitario);

    return {
      externalId: item.platilloId,
      productExternalId: productExternalId(order.restaurantId, item.platilloId),
      ...(menuItem?.sku ? { sku: menuItem.sku } : {}),
      name: item.nombre,
      quantity: item.cantidad,
      unitPriceCents,
      priceCents: unitPriceCents,
      taxRate,
      ...(item.notas ? { notes: item.notas } : {}),
    };
  });

  const payload: SaleCompletedPayload = {
    externalId: order.id,
    branchId: restaurant?.branchId?.trim() || "main",
    currency: "MXN",
    items,
    inventoryLines: buildInventoryLines(order.restaurantId, order, menu),
    subtotalCents: toCents(subtotal),
    taxCents: toCents(tax),
    tipCents: toCents(tipAmount),
    totalCents: toCents(total),
    payment: {
      method: paymentMethod,
      paidAt: new Date().toISOString(),
    },
    waiter: {
      externalId: order.poolStaff,
      name: order.poolStaffName?.trim() || "Sin asignar",
    },
    restaurant: {
      externalId: order.restaurantId,
      ...(restaurant?.name ? { name: restaurant.name } : {}),
    },
    closedAt: new Date().toISOString(),
    source: "servitotal",
  };

  return createOutboxEvent({
    id: `sale_${order.id}`,
    type: "sale.completed",
    restaurantId: order.restaurantId,
    idempotencyKey: `sale.completed:${order.id}`,
    payload,
    maxAttempts: SALE_MAX_ATTEMPTS,
  });
}

export function buildProductUpsertEvent(args: {
  restaurantId: string;
  restaurantName?: string;
  item: MenuItem;
}): OutboxEvent<ProductUpsertPayload> {
  const externalId = productExternalId(args.restaurantId, args.item.id);
  const payload: ProductUpsertPayload = {
    externalId,
    restaurantExternalId: args.restaurantId,
    ...(args.item.sku ? { sku: args.item.sku } : {}),
    name: args.item.name,
    ...(args.item.description ? { description: args.item.description } : {}),
    priceCents: toCents(args.item.price),
    taxRate: 0.16,
    category: args.item.category,
    available: args.item.available,
    ...(args.item.recipe && args.item.recipe.length > 0
      ? { recipe: args.item.recipe }
      : {}),
  };

  const eventId = createEventId(`product_upsert_${externalId}`);
  return createOutboxEvent({
    id: eventId,
    type: "product.upsert",
    restaurantId: args.restaurantId,
    idempotencyKey: `product.upsert:${eventId}`,
    payload,
  });
}

export function buildProductDeleteEvent(args: {
  restaurantId: string;
  itemId: string;
}): OutboxEvent<ProductDeletePayload> {
  const externalId = productExternalId(args.restaurantId, args.itemId);
  const eventId = createEventId(`product_delete_${externalId}`);
  return createOutboxEvent({
    id: eventId,
    type: "product.delete",
    restaurantId: args.restaurantId,
    idempotencyKey: `product.delete:${eventId}`,
    payload: {
      externalId,
      restaurantExternalId: args.restaurantId,
    },
  });
}

export interface EmployeeSource {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  position?: EmployeePosition;
  branchId?: string;
  status?: "ACTIVE" | "INACTIVE";
}

export function buildEmployeeUpsertEvent(args: {
  restaurantId: string;
  employee: EmployeeSource;
}): OutboxEvent<EmployeeUpsertPayload> {
  const { employee, restaurantId } = args;
  const payload: EmployeeUpsertPayload = {
    externalId: employee.uid,
    restaurantExternalId: restaurantId,
    branchId: employee.branchId?.trim() || "main",
    name: employee.name,
    email: employee.email,
    ...(employee.phone ? { phone: employee.phone } : {}),
    position: employee.position ?? "waiter",
    status: employee.status === "INACTIVE" ? "inactive" : "active",
  };

  const eventId = createEventId(`employee_upsert_${employee.uid}`);
  return createOutboxEvent({
    id: eventId,
    type: "employee.upsert",
    restaurantId,
    idempotencyKey: `employee.upsert:${eventId}`,
    payload,
  });
}

export function buildAttendanceEvent(args: {
  shift: StaffShift;
  type: "in" | "out";
  occurredAt?: string;
}): OutboxEvent<AttendancePayload> {
  const { shift } = args;
  return createOutboxEvent({
    id: `attendance_${shift.id}_${args.type}`,
    type: "employee.attendance",
    restaurantId: shift.restaurantId,
    idempotencyKey: `employee.attendance:${shift.id}:${args.type}`,
    payload: {
      employeeExternalId: shift.staffUid,
      branchId: shift.branchId,
      shiftExternalId: shift.id,
      type: args.type,
      occurredAt: args.occurredAt ?? new Date().toISOString(),
      source: "servitotal",
    },
  });
}

export function buildShiftEvent(shift: StaffShift): OutboxEvent<ShiftPayload> {
  return createOutboxEvent({
    id: `shift_${shift.id}_${shift.status}`,
    type: "employee.shift",
    restaurantId: shift.restaurantId,
    idempotencyKey: `employee.shift:${shift.id}:${shift.status}`,
    payload: {
      shiftExternalId: shift.id,
      employeeExternalId: shift.staffUid,
      branchId: shift.branchId,
      startedAt: shift.startedAt,
      ...(shift.endedAt ? { endedAt: shift.endedAt } : {}),
      ...(typeof shift.hours === "number" ? { hours: shift.hours } : {}),
      status: shift.status,
    },
  });
}

export function buildInventoryConsumeEvent(args: {
  restaurantId: string;
  referenceId: string;
  branchId?: string;
  reason: string;
  lines: InventoryLine[];
}): OutboxEvent<InventoryConsumePayload> {
  return createOutboxEvent({
    id: `consume_${args.referenceId}`,
    type: "inventory.consume",
    restaurantId: args.restaurantId,
    idempotencyKey: `inventory.consume:${args.referenceId}`,
    payload: {
      externalId: args.referenceId,
      branchId: args.branchId?.trim() || "main",
      reason: args.reason,
      occurredAt: new Date().toISOString(),
      lines: args.lines,
    },
  });
}
