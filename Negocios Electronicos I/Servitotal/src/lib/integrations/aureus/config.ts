import type { AureusConfig } from "./types";

function bool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === "") return fallback;
  return raw.trim().toLowerCase() === "true";
}

function num(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function readAureusConfig(): AureusConfig {
  const apiUrl = (process.env.AUREUS_API_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const apiKey = (process.env.AUREUS_API_KEY ?? "").trim();
  const rawPrefix =
    (process.env.AUREUS_API_PREFIX ?? "").trim() || "/api/v1";
  const apiPrefix = "/" + rawPrefix.replace(/^\/+|\/+$/g, "");
  const enabled = bool(process.env.AUREUS_SYNC_ENABLED, false);

  const missing: string[] = [];
  if (!apiUrl) missing.push("AUREUS_API_URL");
  if (!apiKey) missing.push("AUREUS_API_KEY");

  return {
    apiUrl,
    apiKey,
    apiPrefix,
    enabled,
    configured: enabled && apiUrl.length > 0 && apiKey.length > 0,
    missing,
    timeoutMs: num(process.env.AUREUS_TIMEOUT_MS, 8000),
    branchId: (process.env.AUREUS_BRANCH_ID ?? "main").trim() || "main",
    syncAttendance: bool(process.env.AUREUS_SYNC_ATTENDANCE, true),
    syncInventory: bool(process.env.AUREUS_SYNC_INVENTORY, true),
    stockCacheMs: num(process.env.AUREUS_STOCK_CACHE_MS, 30000),
  };
}

export function isCronAuthorized(req: Request): boolean {
  const secret = (process.env.CRON_SECRET ?? "").trim();
  if (!secret) {
    return process.env.NODE_ENV !== "production";
  }

  const header = req.headers.get("authorization") ?? "";
  const bearer = header.startsWith("Bearer ")
    ? header.slice("Bearer ".length).trim()
    : "";
  const headerSecret = (req.headers.get("x-cron-secret") ?? "").trim();

  return bearer === secret || headerSecret === secret;
}
