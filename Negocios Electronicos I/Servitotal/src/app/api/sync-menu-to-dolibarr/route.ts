import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TAX_RATE = 0.16;
const REQUEST_TIMEOUT_MS = 12000;

type SyncAction = "upsert" | "delete";

interface MenuItemPayload {
  id: string;
  name?: string;
  description?: string;
  price?: number;
  category?: string;
  available?: boolean;
  dolibarrProductId?: number;
}

interface SyncBody {
  restaurantId: string;
  restaurantName?: string;
  action?: SyncAction;
  item: MenuItemPayload;
}

function getConfig() {
  return {
    apiUrl: (process.env.DOLIBARR_API_URL || "").trim().replace(/\/+$/, ""),
    apiKey: (process.env.DOLIBARR_API_KEY || "").trim(),
    enabled:
      (process.env.DOLIBARR_SYNC_ENABLED || "").trim().toLowerCase() === "true",
  };
}

function buildProductRef(restaurantId: string, itemId: string) {
  const restaurantHash = createHash("sha1")
    .update(restaurantId)
    .digest("hex")
    .slice(0, 4)
    .toUpperCase();
  const itemHash = createHash("sha1")
    .update(`${restaurantId}:${itemId}`)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
  return `SV-${restaurantHash}-${itemHash}`;
}

async function dolibarrRequest(
  apiUrl: string,
  apiKey: string,
  path: string,
  init: RequestInit = {}
) {
  const res = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: {
      DOLAPIKEY: apiKey,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  return { ok: res.ok, status: res.status, body };
}

function responseMessage(res: { status: number; body: unknown }) {
  if (res.body && typeof res.body === "object") {
    const error = (res.body as { error?: { message?: string } }).error;
    if (error?.message) return error.message;
  }
  if (typeof res.body === "string" && res.body.trim()) return res.body.slice(0, 300);
  return `Dolibarr HTTP ${res.status}`;
}

function productIdFrom(value: unknown): number {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (value && typeof value === "object") {
    const id = Number((value as { id?: unknown }).id);
    if (Number.isInteger(id) && id > 0) return id;
  }
  return 0;
}

function buildProductBody(
  ref: string,
  item: MenuItemPayload,
  restaurantId: string,
  restaurantName: string
) {
  const price = Math.max(0, Number(item.price) || 0);
  const priceTtc = Math.round(price * (1 + TAX_RATE) * 100) / 100;
  const category = item.category?.trim() || "Sin categoría";
  const description = [
    item.description?.trim(),
    `Servitotal · ${restaurantName} · ${category}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    ref,
    label: item.name?.trim() || "Platillo",
    description,
    price,
    price_ttc: priceTtc,
    tva_tx: 16,
    type: 0,
    status: item.available === false ? 0 : 1,
    note_private: `Servitotal · restaurante ${restaurantId} · platillo ${item.id}`,
  };
}

async function findProductByRef(
  apiUrl: string,
  apiKey: string,
  ref: string
) {
  const res = await dolibarrRequest(
    apiUrl,
    apiKey,
    `/products/ref/${encodeURIComponent(ref)}`
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`No se pudo buscar el producto: ${responseMessage(res)}`);
  return res.body;
}

async function createProduct(
  apiUrl: string,
  apiKey: string,
  body: ReturnType<typeof buildProductBody>
) {
  const res = await dolibarrRequest(apiUrl, apiKey, "/products", {
    method: "POST",
    body: JSON.stringify(body),
  });

  if (res.ok) {
    const id = productIdFrom(res.body);
    if (!id) throw new Error("Dolibarr creó el producto pero no devolvió un ID.");
    return id;
  }

  if (res.status === 409) {
    const existing = await findProductByRef(apiUrl, apiKey, body.ref);
    const id = productIdFrom(existing);
    if (id) return id;
  }

  throw new Error(`No se pudo crear el producto: ${responseMessage(res)}`);
}

async function updateProduct(
  apiUrl: string,
  apiKey: string,
  productId: number,
  body: ReturnType<typeof buildProductBody>
) {
  const res = await dolibarrRequest(apiUrl, apiKey, `/products/${productId}`, {
    method: "PUT",
    body: JSON.stringify({
      label: body.label,
      description: body.description,
      price: body.price,
      price_ttc: body.price_ttc,
      tva_tx: body.tva_tx,
      status: body.status,
      note_private: body.note_private,
    }),
  });

  if (res.status === 404) return false;
  if (!res.ok) {
    throw new Error(`No se pudo actualizar el producto: ${responseMessage(res)}`);
  }
  return true;
}

async function upsertProduct(
  apiUrl: string,
  apiKey: string,
  item: MenuItemPayload,
  restaurantId: string,
  restaurantName: string
) {
  const ref = buildProductRef(restaurantId, item.id);
  const body = buildProductBody(ref, item, restaurantId, restaurantName);
  const existingId = Number(item.dolibarrProductId) || 0;

  if (existingId > 0) {
    const updated = await updateProduct(apiUrl, apiKey, existingId, body);
    if (updated) {
      return { productId: existingId, ref, created: false, updated: true };
    }
  }

  const existingByRef = await findProductByRef(apiUrl, apiKey, ref);
  const refId = productIdFrom(existingByRef);
  if (refId > 0) {
    await updateProduct(apiUrl, apiKey, refId, body);
    return { productId: refId, ref, created: false, updated: true };
  }

  const productId = await createProduct(apiUrl, apiKey, body);
  return { productId, ref, created: true, updated: false };
}

async function deleteProduct(
  apiUrl: string,
  apiKey: string,
  item: MenuItemPayload,
  restaurantId: string
) {
  const existingId = Number(item.dolibarrProductId) || 0;
  let productId = existingId;

  if (!productId) {
    const ref = buildProductRef(restaurantId, item.id);
    const existing = await findProductByRef(apiUrl, apiKey, ref);
    productId = productIdFrom(existing);
    if (!productId) {
      return { deleted: true, disabled: false, alreadyGone: true };
    }
  }

  const res = await dolibarrRequest(apiUrl, apiKey, `/products/${productId}`, {
    method: "DELETE",
  });

  if (res.ok || res.status === 404) {
    return { deleted: true, disabled: false, productId };
  }

  // Dolibarr no permite borrar productos usados. En ese caso se desactiva
  // para conservar el historial de pedidos/facturas.
  if (res.status === 409) {
    const disable = await dolibarrRequest(apiUrl, apiKey, `/products/${productId}`, {
      method: "PUT",
      body: JSON.stringify({ status: 0 }),
    });
    if (disable.ok || disable.status === 404) {
      return { deleted: false, disabled: true, productId };
    }
    throw new Error(
      `No se pudo borrar ni desactivar el producto: ${responseMessage(disable)}`
    );
  }

  throw new Error(`No se pudo borrar el producto: ${responseMessage(res)}`);
}

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: Request) {
  const authedUser = await verifyFirebaseIdToken(req);
  if (!authedUser) {
    return fail(401, "Sesión no válida. Inicia sesión de nuevo.");
  }

  const config = getConfig();
  if (!config.enabled || !config.apiUrl || !config.apiKey) {
    return fail(
      503,
      "La sincronización con Dolibarr no está configurada en el servidor."
    );
  }

  let body: SyncBody;
  try {
    body = (await req.json()) as SyncBody;
  } catch {
    return fail(400, "No pudimos leer la solicitud del menú.");
  }

  const restaurantId = String(body?.restaurantId || "").trim();
  const item = body?.item;
  const action: SyncAction = body?.action === "delete" ? "delete" : "upsert";

  if (!restaurantId || !item?.id) {
    return fail(400, "Falta el restaurante o el identificador del platillo.");
  }

  // El menú solo lo edita el administrador/dueño del restaurante.
  // En Servitotal el restaurantId del ADMIN es su propio UID de Firebase.
  if (authedUser.uid !== restaurantId) {
    return fail(403, "No tienes permisos para modificar el menú de este restaurante.");
  }

  const restaurantName =
    typeof body.restaurantName === "string" && body.restaurantName.trim()
      ? body.restaurantName.trim()
      : "Restaurante Servitotal";

  try {
    if (action === "delete") {
      const result = await deleteProduct(
        config.apiUrl,
        config.apiKey,
        item,
        restaurantId
      );
      return NextResponse.json({ ok: true, action, ...result });
    }

    if (!item.name?.trim()) {
      return fail(400, "El platillo no tiene nombre.");
    }
    if (!Number.isFinite(Number(item.price)) || Number(item.price) < 0) {
      return fail(400, "El precio del platillo no es válido.");
    }

    const result = await upsertProduct(
      config.apiUrl,
      config.apiKey,
      item,
      restaurantId,
      restaurantName
    );
    return NextResponse.json({ ok: true, action, ...result });
  } catch (err) {
    console.error("[sync-menu-to-dolibarr] Error:", err);
    return fail(
      502,
      err instanceof Error
        ? err.message
        : "No se pudo sincronizar el platillo con Dolibarr."
    );
  }
}
