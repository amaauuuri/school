import { auth } from "./firebase";
import type { MenuItem } from "./types";

export interface MenuProductSyncResult {
  ok: boolean;
  productId?: number;
  ref?: string;
  created?: boolean;
  updated?: boolean;
  deleted?: boolean;
  disabled?: boolean;
  alreadyGone?: boolean;
  error?: string;
}

export async function syncMenuProduct(params: {
  restaurantId: string;
  restaurantName?: string;
  item: MenuItem;
  action?: "upsert" | "delete";
}): Promise<MenuProductSyncResult> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    return {
      ok: false,
      error: "Sesión no válida. Inicia sesión de nuevo para sincronizar el menú.",
    };
  }

  try {
    const res = await fetch("/api/sync-menu-to-dolibarr", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        restaurantId: params.restaurantId,
        restaurantName: params.restaurantName,
        action: params.action ?? "upsert",
        item: params.item,
      }),
      signal: AbortSignal.timeout(45000),
    });

    const data = (await res.json().catch(() => null)) as
      | MenuProductSyncResult
      | null;

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `No se pudo sincronizar el platillo (HTTP ${res.status}).`,
      };
    }

    return data;
  } catch (err) {
    console.error("Menu product sync error:", err);
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo conectar con la sincronización del menú.",
    };
  }
}
