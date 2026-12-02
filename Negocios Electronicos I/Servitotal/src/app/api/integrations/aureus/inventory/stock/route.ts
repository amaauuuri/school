import { NextResponse } from "next/server";
import { readAureusConfig } from "@/lib/integrations/aureus/config";
import { fetchStock } from "@/lib/integrations/aureus/inventory";
import { userBelongsToRestaurant } from "@/lib/integrations/outboxServer";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CacheEntry {
  expiresAt: number;
  stock: Array<{ externalId: string; available: number; unit?: string }>;
}

const stockCache = new Map<string, CacheEntry>();
const MAX_PRODUCTS = 100;

export async function GET(req: Request) {
  const user = await verifyFirebaseIdToken(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sesión no válida." },
      { status: 401 }
    );
  }

  const url = new URL(req.url);
  const restaurantId = (url.searchParams.get("restaurantId") ?? "").trim();
  const externalIds = Array.from(
    new Set(
      (url.searchParams.get("external_ids") ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
    )
  ).slice(0, MAX_PRODUCTS);

  if (!restaurantId || externalIds.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Faltan restaurantId o external_ids." },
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

  const cfg = readAureusConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      {
        ok: false,
        error: `AureusERP no está configurado: faltan ${cfg.missing.join(", ")}`,
      },
      { status: 503 }
    );
  }

  const cacheKey = `${restaurantId}|${cfg.branchId}|${externalIds
    .slice()
    .sort()
    .join(",")}`;
  const cached = stockCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ ok: true, stock: cached.stock, cached: true });
  }

  try {
    const response = await fetchStock(cfg, {
      branchId: cfg.branchId,
      externalIds,
    });
    const stock = Array.isArray(response.stock) ? response.stock : [];

    stockCache.set(cacheKey, {
      expiresAt: Date.now() + Math.max(cfg.stockCacheMs, 5000),
      stock,
    });

    return NextResponse.json({ ok: true, stock, cached: false });
  } catch (err) {
    console.error("[aureus-stock] Error consultando inventario:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "No se pudo consultar el inventario de AureusERP.",
      },
      { status: 502 }
    );
  }
}
