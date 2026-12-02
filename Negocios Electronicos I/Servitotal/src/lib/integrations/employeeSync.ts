import { buildEmployeeUpsertEvent, type EmployeeSource } from "./aureus/events";
import type { OutboxEvent } from "./aureus/types";
import { enqueueOutbox, flushOutbox } from "./outboxClient";

export interface EmployeeSyncResult {
  ok: boolean;
  queued?: boolean;
  eventId?: string;
  error?: string;
  warning?: string;
}

export interface EmployeeBatchSyncResult {
  queued: number;
  processed: number;
  failed: number;
  warning?: string;
}

async function syncEmployeeEvent(
  restaurantId: string,
  event: OutboxEvent
): Promise<EmployeeSyncResult> {
  await enqueueOutbox(event);
  const flush = await flushOutbox(restaurantId, [event.id]);

  if (!flush.ok) {
    return {
      ok: true,
      queued: true,
      eventId: event.id,
      warning:
        flush.error ??
        "El empleado quedó en cola; el cron lo sincronizará automáticamente.",
    };
  }

  if (flush.summary?.disabled) {
    return {
      ok: true,
      queued: true,
      eventId: event.id,
      warning: `Integración pendiente de configuración: ${(
        flush.summary.missing ?? []
      ).join(", ")}`,
    };
  }

  const result = flush.summary?.results.find(
    (entry) => entry.eventId === event.id
  );

  if (!result) {
    return {
      ok: true,
      queued: true,
      eventId: event.id,
      warning: "El empleado quedó en cola; se procesará en el próximo ciclo.",
    };
  }

  if (!result.ok) {
    return { ok: false, eventId: event.id, error: result.error };
  }

  return { ok: true, eventId: event.id };
}

export async function registerEmployeeInErp(
  restaurantId: string,
  employee: EmployeeSource
): Promise<EmployeeSyncResult> {
  try {
    const event = buildEmployeeUpsertEvent({ restaurantId, employee });
    return await syncEmployeeEvent(restaurantId, event);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo encolar la sincronización del empleado.",
    };
  }
}

export async function syncEmployeesBatch(
  restaurantId: string,
  employees: EmployeeSource[]
): Promise<EmployeeBatchSyncResult> {
  const events: OutboxEvent[] = [];

  for (const employee of employees) {
    const event = buildEmployeeUpsertEvent({ restaurantId, employee });
    await enqueueOutbox(event);
    events.push(event);
  }

  const flush = await flushOutbox(
    restaurantId,
    events.map((event) => event.id)
  );
  if (!flush.ok) {
    return {
      queued: events.length,
      processed: 0,
      failed: 0,
      warning:
        flush.error ??
        "Los empleados quedaron en cola; el cron los procesará automáticamente.",
    };
  }

  if (flush.summary?.disabled) {
    return {
      queued: events.length,
      processed: 0,
      failed: 0,
      warning: `Integración pendiente de configuración: ${(
        flush.summary.missing ?? []
      ).join(", ")}`,
    };
  }

  const results = flush.summary?.results ?? [];
  return {
    queued: events.length,
    processed: flush.summary?.processed ?? 0,
    failed: results.filter((entry) => !entry.ok).length,
  };
}

export async function deactivateEmployeeInErp(
  restaurantId: string,
  employee: EmployeeSource
): Promise<EmployeeSyncResult> {
  return registerEmployeeInErp(restaurantId, {
    ...employee,
    status: "INACTIVE",
  });
}
