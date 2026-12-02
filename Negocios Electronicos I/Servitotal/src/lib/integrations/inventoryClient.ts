import { auth } from "../firebase";

export interface AvailabilityResult {
  ok: boolean;
  stock: Record<string, number>;
  error?: string;
}

interface StockApiResponse {
  ok?: boolean;
  stock?: Array<{ externalId: string; available: number }>;
  error?: string;
}

const CHUNK_SIZE = 100;

async function fetchChunk(
  token: string,
  restaurantId: string,
  externalIds: string[]
): Promise<AvailabilityResult> {
  const query = new URLSearchParams({
    restaurantId,
    external_ids: externalIds.join(","),
  });

  try {
    const res = await fetch(
      `/api/integrations/aureus/inventory/stock?${query.toString()}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      }
    );

    const data = (await res.json().catch(() => null)) as StockApiResponse | null;
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        stock: {},
        error:
          data?.error ??
          `No se pudo consultar el inventario (HTTP ${res.status}).`,
      };
    }

    const stock: Record<string, number> = {};
    for (const item of data.stock ?? []) {
      const available = Number(item.available);
      if (item.externalId && Number.isFinite(available)) {
        stock[item.externalId] = available;
      }
    }

    return { ok: true, stock };
  } catch (err) {
    return {
      ok: false,
      stock: {},
      error:
        err instanceof Error
          ? err.message
          : "No se pudo consultar el inventario de AureusERP.",
    };
  }
}

export async function fetchInventoryAvailability(
  restaurantId: string,
  externalIds: string[]
): Promise<AvailabilityResult> {
  if (externalIds.length === 0) return { ok: true, stock: {} };

  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    return { ok: false, stock: {}, error: "Sesión no válida." };
  }

  const chunks: string[][] = [];
  for (let index = 0; index < externalIds.length; index += CHUNK_SIZE) {
    chunks.push(externalIds.slice(index, index + CHUNK_SIZE));
  }

  const responses = await Promise.all(
    chunks.map((chunk) => fetchChunk(token, restaurantId, chunk))
  );

  const stock: Record<string, number> = {};
  let firstError: string | undefined;

  for (const response of responses) {
    if (!response.ok) {
      firstError = firstError ?? response.error;
      continue;
    }
    Object.assign(stock, response.stock);
  }

  return {
    ok: responses.some((response) => response.ok),
    stock,
    ...(firstError ? { error: firstError } : {}),
  };
}
