import { NextResponse } from "next/server";
import type {
  OutboxEvent,
  OutboxEventType,
} from "@/lib/integrations/aureus/types";
import {
  enqueueEventServer,
  userBelongsToRestaurant,
} from "@/lib/integrations/outboxServer";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_TYPES: OutboxEventType[] = [
  "sale.completed",
  "sale.created",
  "sale.upsert",
  "product.upsert",
  "product.delete",
  "employee.upsert",
  "employee.attendance",
  "employee.shift",
  "inventory.consume",
];

const OWNER_ONLY_TYPES: OutboxEventType[] = [
  "product.upsert",
  "product.delete",
  "employee.upsert",
  "inventory.consume",
];

function isOutboxEvent(value: unknown): value is OutboxEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Partial<OutboxEvent>;

  return (
    typeof event.id === "string" &&
    event.id.length > 0 &&
    typeof event.type === "string" &&
    ALLOWED_TYPES.includes(event.type as OutboxEventType) &&
    typeof event.restaurantId === "string" &&
    event.restaurantId.length > 0 &&
    typeof event.idempotencyKey === "string" &&
    event.idempotencyKey.length > 0 &&
    event.payload !== undefined &&
    event.status === "pending" &&
    event.attempts === 0 &&
    typeof event.maxAttempts === "number" &&
    typeof event.availableAt === "string" &&
    typeof event.createdAt === "string" &&
    typeof event.updatedAt === "string"
  );
}

export async function POST(req: Request) {
  const user = await verifyFirebaseIdToken(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sesión no válida." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "JSON inválido." },
      { status: 400 }
    );
  }

  const candidate =
    body && typeof body === "object" && "event" in body
      ? (body as { event: unknown }).event
      : body;

  if (!isOutboxEvent(candidate)) {
    return NextResponse.json(
      { ok: false, error: "Evento de outbox inválido." },
      { status: 400 }
    );
  }

  const event = candidate;

  const allowed = await userBelongsToRestaurant(
    user.uid,
    event.restaurantId
  );
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "No tienes acceso a este restaurante." },
      { status: 403 }
    );
  }

  // Ventas/asistencias las puede encolar el staff. Cambios de catálogo,
  // empleados e inventario manual quedan reservados al dueño.
  if (
    OWNER_ONLY_TYPES.includes(event.type) &&
    user.uid !== event.restaurantId
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Solo el administrador puede encolar este tipo de evento.",
      },
      { status: 403 }
    );
  }

  try {
    await enqueueEventServer(event);
    return NextResponse.json({ ok: true, eventId: event.id });
  } catch (err) {
    console.error("[aureus-events] No se pudo encolar el evento:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "No se pudo encolar el evento en el servidor.",
      },
      { status: 503 }
    );
  }
}
