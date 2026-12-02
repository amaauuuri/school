import { aureusRequest } from "./client";
import type {
  AureusConfig,
  SaleCompletedPayload,
  SalePushResponse,
} from "./types";

export async function pushSale(
  cfg: AureusConfig,
  payload: SaleCompletedPayload,
  idempotencyKey: string
): Promise<SalePushResponse> {
  return aureusRequest<SalePushResponse>(cfg, "/sales", {
    method: "POST",
    body: payload,
    idempotencyKey,
  });
}
