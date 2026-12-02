import { aureusRequest } from "./client";
import type {
  AureusConfig,
  ProductPushResponse,
  ProductUpsertPayload,
} from "./types";

export async function pushProductUpsert(
  cfg: AureusConfig,
  payload: ProductUpsertPayload,
  idempotencyKey: string
): Promise<ProductPushResponse> {
  return aureusRequest<ProductPushResponse>(cfg, "/products", {
    method: "POST",
    body: payload,
    idempotencyKey,
  });
}

export async function pushProductDelete(
  cfg: AureusConfig,
  externalId: string,
  idempotencyKey: string
): Promise<{ deleted?: boolean; disabled?: boolean; duplicate?: boolean }> {
  return aureusRequest(cfg, `/products/${encodeURIComponent(externalId)}`, {
    method: "DELETE",
    idempotencyKey,
  });
}
