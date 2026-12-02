import type { AureusConfig } from "./types";

export class AureusConfigError extends Error {
  readonly retryable = false;

  constructor(message: string) {
    super(message);
    this.name = "AureusConfigError";
  }
}

export class AureusNetworkError extends Error {
  readonly retryable = true;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AureusNetworkError";
  }
}

export class AureusHttpError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.name = "AureusHttpError";
    this.status = status;
    this.body = body;
  }

  get retryable(): boolean {
    return (
      this.status === 408 ||
      this.status === 425 ||
      this.status === 429 ||
      this.status >= 500
    );
  }
}

export interface AureusRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

function bodyPreview(body: unknown, max = 600): string {
  let text: string;
  if (typeof body === "string") {
    text = body;
  } else {
    try {
      text = JSON.stringify(body);
    } catch {
      text = String(body);
    }
  }
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function ensureAureusConfigured(cfg: AureusConfig): void {
  if (!cfg.enabled) {
    throw new AureusConfigError(
      "AUREUS_SYNC_ENABLED no es 'true'. La integración está deshabilitada."
    );
  }
  if (cfg.missing.length > 0) {
    throw new AureusConfigError(
      `Configuración de AureusERP incompleta: faltan ${cfg.missing.join(", ")}`
    );
  }
}

export async function aureusRequest<T>(
  cfg: AureusConfig,
  path: string,
  options: AureusRequestOptions = {}
): Promise<T> {
  ensureAureusConfigured(cfg);

  const method = options.method ?? "GET";
  const url = `${cfg.apiUrl}${cfg.apiPrefix}${path}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-API-Key": cfg.apiKey,
    ...(options.headers ?? {}),
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? cfg.timeoutMs),
    });
  } catch (err) {
    throw new AureusNetworkError(
      `No se pudo conectar con AureusERP (${method} ${path}): ${
        err instanceof Error ? err.message : "error de red"
      }`,
      { cause: err }
    );
  }

  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!res.ok) {
    throw new AureusHttpError(
      res.status,
      body,
      `AureusERP HTTP ${res.status} (${method} ${path}): ${bodyPreview(body)}`
    );
  }

  return body as T;
}
