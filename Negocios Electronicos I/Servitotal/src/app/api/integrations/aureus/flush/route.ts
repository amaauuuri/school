import { NextResponse } from "next/server";
import {
  processOutbox,
  requeueDeadEvents,
  userBelongsToRestaurant,
} from "@/lib/integrations/outboxServer";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface FlushBody {
  restaurantId?: string;
  eventIds?: string[];
  limit?: number;
  retryDead?: boolean;
}

export async function POST(req: Request) {
  const user = await verifyFirebaseIdToken(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sesión no válida." },
      { status: 401 }
    );
  }

  let body: FlushBody;
  try {
    body = (await req.json()) as FlushBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Solicitud inválida." },
      { status: 400 }
    );
  }

  const restaurantId = String(body.restaurantId ?? "").trim();
  if (!restaurantId) {
    return NextResponse.json(
      { ok: false, error: "Falta restaurantId." },
      { status: 400 }
    );
  }

  const allowed = await userBelongsToRestaurant(user.uid, restaurantId);
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "No tienes acceso a este restaurante." },
      { status: 403 }
    );
  }

  try {
    const eventIds = Array.isArray(body.eventIds)
      ? body.eventIds
          .filter((id): id is string => typeof id === "string")
          .map((id) => id.trim())
          .filter(Boolean)
          .slice(0, 100)
      : undefined;

    if (body.retryDead === true) {
      await requeueDeadEvents(restaurantId, 50);
    }

    const summary = await processOutbox({
      restaurantId,
      eventIds,
      limit: Number(body.limit) || 25,
      workerId: `flush-${user.uid.slice(0, 8)}`,
    });

    if (summary.disabled) {
      return NextResponse.json(
        {
          ok: false,
          error: `Integración no configurada: ${(summary.missing ?? []).join(
            ", "
          )}`,
          summary,
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    console.error("[aureus-flush] Error inesperado:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Error inesperado al procesar la cola.",
      },
      { status: 500 }
    );
  }
}
