import type { MenuItem } from "@/lib/types";
import { buildProductDeleteEvent, buildProductUpsertEvent } from "./aureus/events";
import type { OutboxEvent, ProductPushResponse } from "./aureus/types";
import { enqueueOutbox, flushOutbox } from "./outboxClient";

export interface MenuProductSyncResult {
  ok: boolean;
  queued?: boolean;
  eventId?: string;
  productId?: number | string;
  sku?: string;
  error?: string;
  warning?: string;
}

export interface MenuBatchSyncResult {
  queued: number;
  processed: number;
  results: Array<{
    itemId: string;
    ok: boolean;
    productId?: number | string;
    sku?: string;
    error?: string;
  }>;
  warning?: string;
}

function extractProduct(
  result: unknown
): { productId?: number | string; sku?: string } {
  if (!result || typeof result !== "object") return {};
  const value = result as ProductPushResponse & {
    product_id?: number | string;
  };
  const productId = value.productId ?? value.product_id;
  return {
    ...(productId !== undefined ? { productId } : {}),
    ...(value.sku !== undefined ? { sku: value.sku } : {}),
  };
}

async function syncEvent(
  restaurantId: string,
  event: OutboxEvent
): Promise<MenuProductSyncResult> {
  await enqueueOutbox(event);
  const flush = await flushOutbox(restaurantId, [event.id]);

  if (!flush.ok) {
    return {
      ok: true,
      queued: true,
      eventId: event.id,
      warning:
        flush.error ??
        "El evento quedó en cola; el cron lo procesará automáticamente.",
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
      warning: "El evento quedó en cola; se procesará en el próximo ciclo.",
    };
  }

  if (!result.ok) {
    return { ok: false, eventId: event.id, error: result.error };
  }

  return {
    ok: true,
    eventId: event.id,
    ...(event.type === "product.upsert" ? extractProduct(result.result) : {}),
  };
}

export async function syncMenuProduct(params: {
  restaurantId: string;
  restaurantName?: string;
  item: MenuItem;
  action?: "upsert" | "delete";
}): Promise<MenuProductSyncResult> {
  const action = params.action ?? "upsert";
  const event =
    action === "delete"
      ? buildProductDeleteEvent({
          restaurantId: params.restaurantId,
          itemId: params.item.id,
        })
      : buildProductUpsertEvent({
          restaurantId: params.restaurantId,
          restaurantName: params.restaurantName,
          item: params.item,
        });

  try {
    return await syncEvent(params.restaurantId, event);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo encolar la sincronización del platillo.",
    };
  }
}

export async function syncMenuBatch(params: {
  restaurantId: string;
  restaurantName?: string;
  items: MenuItem[];
  action?: "upsert" | "delete";
}): Promise<MenuBatchSyncResult> {
  const action = params.action ?? "upsert";
  const events: Array<{ itemId: string; event: OutboxEvent }> = [];

  for (const item of params.items) {
    const event =
      action === "delete"
        ? buildProductDeleteEvent({
            restaurantId: params.restaurantId,
            itemId: item.id,
          })
        : buildProductUpsertEvent({
            restaurantId: params.restaurantId,
            restaurantName: params.restaurantName,
            item,
          });
    await enqueueOutbox(event);
    events.push({ itemId: item.id, event });
  }

  const flush = await flushOutbox(
    params.restaurantId,
    events.map(({ event }) => event.id)
  );
  if (!flush.ok) {
    return {
      queued: events.length,
      processed: 0,
      results: [],
      warning:
        flush.error ??
        "Los eventos quedaron en cola; el cron los procesará automáticamente.",
    };
  }

  if (flush.summary?.disabled) {
    return {
      queued: events.length,
      processed: 0,
      results: [],
      warning: `Integración pendiente de configuración: ${(
        flush.summary.missing ?? []
      ).join(", ")}`,
    };
  }

  const resultByEventId = new Map(
    (flush.summary?.results ?? []).map((entry) => [entry.eventId, entry])
  );

  return {
    queued: events.length,
    processed: flush.summary?.processed ?? 0,
    results: events.map(({ itemId, event }) => {
      const result = resultByEventId.get(event.id);
      if (!result) return { itemId, ok: true };
      return {
        itemId,
        ok: result.ok,
        ...(result.ok && event.type === "product.upsert"
          ? extractProduct(result.result)
          : {}),
        ...(!result.ok ? { error: result.error } : {}),
      };
    }),
  };
}
