import { doc, setDoc, type WriteBatch } from "firebase/firestore";
import { auth, db } from "../firebase";
import type { FlushResponse, OutboxEvent } from "./aureus/types";

export const OUTBOX_COLLECTION = "integration_outbox";

export function outboxDocRef(eventId: string) {
  return doc(db, OUTBOX_COLLECTION, eventId);
}

export function writeOutboxEvent(
  batch: WriteBatch,
  event: OutboxEvent
): string {
  batch.set(outboxDocRef(event.id), event);
  return event.id;
}

async function enqueueOutboxViaServer(event: OutboxEvent): Promise<string> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error("Sesión no válida para encolar el evento.");
  }

  const res = await fetch("/api/integrations/aureus/events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(15000),
  });

  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; error?: string }
    | null;

  if (!res.ok || !data?.ok) {
    throw new Error(
      data?.error ?? `No se pudo encolar el evento (HTTP ${res.status}).`
    );
  }

  return event.id;
}

export async function enqueueOutbox(event: OutboxEvent): Promise<string> {
  try {
    await setDoc(outboxDocRef(event.id), event);
    return event.id;
  } catch (err) {
    // Si las reglas de Firestore aún no permiten escribir la outbox,
    // se encola por el servidor (Firebase Admin) como respaldo.
    console.warn(
      "[aureus-outbox] Escritura directa rechazada; usando el servidor:",
      err
    );
    return enqueueOutboxViaServer(event);
  }
}

export async function flushOutbox(
  restaurantId: string,
  eventIds?: string[],
  retryDead = false
): Promise<FlushResponse> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    return { ok: false, error: "Sesión no válida para procesar la integración." };
  }

  try {
    const res = await fetch("/api/integrations/aureus/flush", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        restaurantId,
        ...(eventIds && eventIds.length > 0 ? { eventIds } : {}),
        ...(retryDead ? { retryDead: true } : {}),
        limit: eventIds?.length ? Math.max(eventIds.length, 10) : 40,
      }),
      keepalive: true,
      signal: AbortSignal.timeout(30000),
    });

    const data = (await res.json().catch(() => null)) as FlushResponse | null;
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error ?? `No se pudo procesar la cola (HTTP ${res.status}).`,
      };
    }

    return data ?? { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo conectar con el procesador de integración.",
    };
  }
}

export function flushOutboxInBackground(
  restaurantId: string,
  eventIds?: string[]
): void {
  void flushOutbox(restaurantId, eventIds).catch((err) => {
    console.error("[aureus-outbox] Error al vaciar la cola:", err);
  });
}
