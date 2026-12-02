import { NextResponse } from "next/server";
import { readAureusConfig } from "@/lib/integrations/aureus/config";
import { pingAureusHealth } from "@/lib/integrations/aureus/inventory";
import { isFirebaseAdminConfigured } from "@/lib/integrations/firebaseAdmin";
import {
  getOutboxCounts,
  getRecentOutboxEvents,
  userBelongsToRestaurant,
} from "@/lib/integrations/outboxServer";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const cfg = readAureusConfig();
  const url = new URL(req.url);
  const restaurantId = (url.searchParams.get("restaurantId") ?? "").trim();

  let outbox = null;
  let lastEvents = null;
  if (restaurantId) {
    const user = await verifyFirebaseIdToken(req);
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Sesión no válida." },
        { status: 401 }
      );
    }

    const allowed = await userBelongsToRestaurant(user.uid, restaurantId);
    if (!allowed) {
      return NextResponse.json(
        { ok: false, error: "No tienes acceso a este restaurante." },
        { status: 403 }
      );
    }

    outbox = await getOutboxCounts(restaurantId);
    lastEvents = await getRecentOutboxEvents(restaurantId, 10);
  }

  let erp:
    | { ok: true; data: unknown }
    | { ok: false; error: string } = {
    ok: false,
    error: "AureusERP no está configurado.",
  };

  if (cfg.configured) {
    try {
      erp = { ok: true, data: await pingAureusHealth(cfg) };
    } catch (err) {
      erp = {
        ok: false,
        error: err instanceof Error ? err.message : "Error desconocido",
      };
    }
  }

  return NextResponse.json({
    ok: cfg.configured && erp.ok,
    enabled: cfg.enabled,
    configured: cfg.configured,
    missing: cfg.missing,
    apiUrl: cfg.apiUrl || null,
    apiKeyPresent: Boolean(cfg.apiKey),
    apiPrefix: cfg.apiPrefix,
    branchId: cfg.branchId,
    syncAttendance: cfg.syncAttendance,
    syncInventory: cfg.syncInventory,
    firebaseAdmin: isFirebaseAdminConfigured(),
    outbox,
    lastEvents,
    erp,
    timestamp: new Date().toISOString(),
  });
}
