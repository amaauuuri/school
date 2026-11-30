import { auth } from "./firebase";
import type {
  DolibarrSyncStatus,
  DolibarrSyncSteps,
  GlobalOrder,
  PaymentMethod,
} from "./types";

export interface DolibarrSyncPayloadItem {
  platilloId: string;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  dolibarrProductId?: number;
  notas?: string;
}

export interface DolibarrSyncPayload {
  orderId: string;
  restaurantId: string;
  restaurantName?: string;
  restaurantAddress?: string;
  restaurantPhone?: string;
  restaurantEmail?: string;
  mesaNumero: number;
  items: DolibarrSyncPayloadItem[];
  totalAmount: number;
  tipAmount: number;
  taxRate: number;
  paymentMethod: PaymentMethod;
  closedAt: string;
  meseroId?: string;
  meseroNombre?: string;
}

export interface DolibarrSyncResult {
  ok: boolean;
  status?: DolibarrSyncStatus;
  partial?: boolean;
  skipped?: boolean;
  orderId?: number;
  invoiceId?: number;
  invoiceRef?: string;
  paymentId?: number;
  steps?: DolibarrSyncSteps;
  failedStep?: string;
  refExt?: string;
  validated?: boolean;
  linesWithProduct?: number;
  linesWithoutProduct?: number;
  attempts?: number;
  error?: string;
}

export function buildDolibarrPayload(
  order: GlobalOrder,
  paymentMethod: PaymentMethod,
  tipAmount: number,
  taxRate: number,
  restaurant?: {
    name?: string;
    address?: string;
    phone?: string;
    email?: string;
  }
): DolibarrSyncPayload {
  return {
    orderId: order.id,
    restaurantId: order.restaurantId,
    restaurantName: restaurant?.name,
    restaurantAddress: restaurant?.address,
    restaurantPhone: restaurant?.phone,
    restaurantEmail: restaurant?.email,
    mesaNumero: order.mesaNumero,
    items: order.items.map((item) => ({
      platilloId: item.platilloId,
      nombre: item.nombre,
      cantidad: item.cantidad,
      precioUnitario: item.precioUnitario,
      dolibarrProductId: item.dolibarrProductId,
      notas: item.notas,
    })),
    totalAmount: order.totalAmount,
    tipAmount: Math.round(tipAmount * 100) / 100,
    taxRate,
    paymentMethod,
    closedAt: new Date().toISOString(),
    meseroId: order.poolStaff,
    meseroNombre: order.poolStaffName,
  };
}

/**
 * Lanza la sincronización sin lanzar excepciones.
 * El Route Handler ya reintenta internamente; aquí solo se evita romper la UI.
 */
export async function syncSaleToDolibarr(
  payload: DolibarrSyncPayload
): Promise<DolibarrSyncResult> {
  try {
    console.log("[dolibarr-sync] Enviando venta al Route Handler:", payload.orderId);

    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      return {
        ok: false,
        status: "failed",
        error: "Sesión no válida para sincronizar con Dolibarr.",
      };
    }

    const res = await fetch("/api/sync-dolibarr", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      keepalive: true,
      signal: AbortSignal.timeout(45000),
    });

    const data = (await res.json().catch(() => null)) as DolibarrSyncResult | null;
    console.log("[dolibarr-sync] Respuesta del Route Handler:", res.status, data);
    return data ?? { ok: false, status: "failed", error: `HTTP ${res.status}` };
  } catch (err) {
    console.error("[dolibarr-sync] Falló la llamada al Route Handler:", err);
    return {
      ok: false,
      status: "failed",
      error: err instanceof Error ? err.message : "Error de red",
    };
  }
}
