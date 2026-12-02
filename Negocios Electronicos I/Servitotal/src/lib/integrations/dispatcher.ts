import { readAureusConfig } from "./aureus/config";
import { AureusConfigError, AureusHttpError } from "./aureus/client";
import { pushAttendance, pushEmployeeUpsert, pushShift } from "./aureus/employees";
import { pushInventoryConsumption } from "./aureus/inventory";
import { pushProductDelete, pushProductUpsert } from "./aureus/products";
import { pushSale } from "./aureus/sales";
import type {
  AttendancePayload,
  DispatchOutcome,
  EmployeeUpsertPayload,
  InventoryConsumePayload,
  OutboxEvent,
  ProductDeletePayload,
  ProductUpsertPayload,
  SaleCompletedPayload,
  ShiftPayload,
} from "./aureus/types";

async function withDuplicateHandling<T>(
  operation: () => Promise<T>
): Promise<{ result: T } | { duplicate: true }> {
  try {
    return { result: await operation() };
  } catch (err) {
    if (err instanceof AureusHttpError && err.status === 409) {
      return { duplicate: true };
    }
    throw err;
  }
}

export async function dispatchEvent(
  event: OutboxEvent
): Promise<DispatchOutcome> {
  const cfg = readAureusConfig();

  if (!cfg.enabled) {
    return { skipped: true, result: { reason: "AUREUS_SYNC_ENABLED=false" } };
  }
  if (!cfg.configured) {
    throw new AureusConfigError(
      `Configuración de AureusERP incompleta: faltan ${cfg.missing.join(", ")}`
    );
  }

  switch (event.type) {
    case "sale.completed":
    case "sale.created":
    case "sale.upsert": {
      const payload = event.payload as SaleCompletedPayload;
      const body = cfg.syncInventory
        ? payload
        : { ...payload, inventoryLines: [] };

      const outcome = await withDuplicateHandling(() =>
        pushSale(cfg, body, event.idempotencyKey)
      );
      return "duplicate" in outcome
        ? { duplicate: true }
        : { result: outcome.result };
    }

    case "product.upsert": {
      const payload = event.payload as ProductUpsertPayload;
      const outcome = await withDuplicateHandling(() =>
        pushProductUpsert(cfg, payload, event.idempotencyKey)
      );
      return "duplicate" in outcome
        ? { duplicate: true }
        : { result: outcome.result };
    }

    case "product.delete": {
      const payload = event.payload as ProductDeletePayload;
      try {
        const outcome = await withDuplicateHandling(() =>
          pushProductDelete(cfg, payload.externalId, event.idempotencyKey)
        );
        return "duplicate" in outcome
          ? { duplicate: true }
          : { result: outcome.result };
      } catch (err) {
        if (err instanceof AureusHttpError && err.status === 404) {
          return { duplicate: true, result: { alreadyGone: true } };
        }
        throw err;
      }
    }

    case "employee.upsert": {
      const payload = event.payload as EmployeeUpsertPayload;
      const outcome = await withDuplicateHandling(() =>
        pushEmployeeUpsert(cfg, payload, event.idempotencyKey)
      );
      return "duplicate" in outcome
        ? { duplicate: true }
        : { result: outcome.result };
    }

    case "employee.attendance": {
      if (!cfg.syncAttendance) {
        return { skipped: true, result: { reason: "AUREUS_SYNC_ATTENDANCE=false" } };
      }
      const payload = event.payload as AttendancePayload;
      const outcome = await withDuplicateHandling(() =>
        pushAttendance(cfg, payload, event.idempotencyKey)
      );
      return "duplicate" in outcome
        ? { duplicate: true }
        : { result: outcome.result };
    }

    case "employee.shift": {
      if (!cfg.syncAttendance) {
        return { skipped: true, result: { reason: "AUREUS_SYNC_ATTENDANCE=false" } };
      }
      const payload = event.payload as ShiftPayload;
      const outcome = await withDuplicateHandling(() =>
        pushShift(cfg, payload, event.idempotencyKey)
      );
      return "duplicate" in outcome
        ? { duplicate: true }
        : { result: outcome.result };
    }

    case "inventory.consume": {
      if (!cfg.syncInventory) {
        return { skipped: true, result: { reason: "AUREUS_SYNC_INVENTORY=false" } };
      }
      const payload = event.payload as InventoryConsumePayload;
      const outcome = await withDuplicateHandling(() =>
        pushInventoryConsumption(cfg, payload, event.idempotencyKey)
      );
      return "duplicate" in outcome
        ? { duplicate: true }
        : { result: outcome.result };
    }

    default: {
      throw new AureusConfigError(
        `Tipo de evento de integración no soportado: ${String(
          (event as { type?: unknown }).type
        )}`
      );
    }
  }
}
