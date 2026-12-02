import { aureusRequest } from "./client";
import type {
  AureusConfig,
  InventoryConsumePayload,
  StockResponse,
} from "./types";

export async function pushInventoryConsumption(
  cfg: AureusConfig,
  payload: InventoryConsumePayload,
  idempotencyKey: string
): Promise<{ consumed?: boolean; duplicate?: boolean }> {
  return aureusRequest(cfg, "/inventory/consume", {
    method: "POST",
    body: payload,
    idempotencyKey,
  });
}

export async function fetchStock(
  cfg: AureusConfig,
  params: { branchId?: string; externalIds: string[] }
): Promise<StockResponse> {
  const branchId = params.branchId ?? cfg.branchId;
  const externalIds = params.externalIds.filter(Boolean);
  const query = new URLSearchParams({
    branch_id: branchId,
    external_ids: externalIds.join(","),
  });

  return aureusRequest<StockResponse>(
    cfg,
    `/inventory/stock?${query.toString()}`,
    { method: "GET" }
  );
}

export async function pingAureusHealth(cfg: AureusConfig): Promise<unknown> {
  return aureusRequest(cfg, "/health", {
    method: "GET",
    timeoutMs: 3500,
  });
}
