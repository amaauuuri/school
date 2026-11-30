import { NextResponse } from "next/server";
import type { DolibarrSyncPayload } from "@/lib/dolibarrSync";
import type {
  DolibarrSyncStatus,
  DolibarrSyncSteps,
} from "@/lib/types";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 5000;

type Config = {
  apiUrl: string;
  apiKey: string;
  socid: number;
  warehouseId: number;
  bankAccountId: number;
  enabled: boolean;
  validateOrder: boolean;
  createInvoice: boolean;
  registerPayment: boolean;
  closeOrder: boolean;
  syncThirdParty: boolean;
  orderExtrafields: boolean;
  meseroIdField: string;
  meseroNameField: string;
  tipProductId: number;
  productMap: Record<string, number>;
  productMapError?: string;
  userMap: Record<string, number>;
  userMapError?: string;
  paymentModeMap: Record<string, number>;
  paymentModeMapError?: string;
};

type LogCtx = {
  requestId: string;
  attempt: number;
  stage?: string;
};

type DolibarrOrder = {
  id?: number | string;
  status?: number | string;
  statut?: number | string;
  ref?: string;
  ref_ext?: string;
  billed?: number | string;
  paye?: number | string;
  linkedObjectsIds?: Record<string, unknown>;
};

type DolibarrInvoice = {
  id?: number | string;
  ref?: string;
  ref_ext?: string;
  status?: number | string;
  statut?: number | string;
  paye?: number | string;
  total_ttc?: number | string;
};

type DolibarrOrderLine = {
  desc: string;
  subprice: number;
  qty: number;
  tva_tx: number;
  fk_product: number;
  product_type: number;
  remise_percent: number;
  localtax1_tx: number;
  localtax2_tx: number;
  info_bits: number;
  fk_remise_except: number;
  price_base_type: "HT";
  date_start: string;
  date_end: string;
  rang: number;
  special_code: number;
  fk_parent_line: number;
  fk_fournprice: number;
  pa_ht: number;
  label: string;
  array_options: Record<string, unknown>;
  fk_unit: number;
  origin: string;
  origin_id: number;
  multicurrency_subprice: number;
  ref_ext: string;
};

type WaiterInfo = {
  uid?: string;
  name?: string;
  dolibarrUserId: number | null;
};

type SyncProgress = {
  orderId?: number;
  invoiceId?: number;
  invoiceRef?: string;
  paymentId?: number;
  steps: DolibarrSyncSteps;
};

function emptyProgress(): SyncProgress {
  return {
    steps: {
      order: false,
      lines: false,
      orderValidated: false,
      invoice: false,
      invoiceValidated: false,
      payment: false,
    },
  };
}

function parseJsonRecord(
  rawValue: string | undefined,
  fallback: Record<string, number>
): { value: Record<string, number>; error?: string } {
  try {
    const raw = JSON.parse(rawValue ?? "{}");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return { value: raw as Record<string, number> };
    }
    return { value: fallback, error: "El valor no es un objeto JSON" };
  } catch (err) {
    return {
      value: fallback,
      error: err instanceof Error ? err.message : "JSON inválido",
    };
  }
}

function readConfig(): Config {
  const enabled =
    (process.env.DOLIBARR_SYNC_ENABLED ?? "").trim().toLowerCase() === "true";
  const apiUrl = (process.env.DOLIBARR_API_URL ?? "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.DOLIBARR_API_KEY ?? "").trim();
  const socid = Number(process.env.DOLIBARR_SOCID ?? 0);
  const warehouseId = Number(process.env.DOLIBARR_WAREHOUSE_ID ?? 0);
  const bankAccountId = Number(process.env.DOLIBARR_BANK_ACCOUNT_ID ?? 0);
  const validateOrder =
    (process.env.DOLIBARR_VALIDATE_ORDER ?? "true").trim().toLowerCase() !==
    "false";
  const createInvoice =
    (process.env.DOLIBARR_CREATE_INVOICE ?? "true").trim().toLowerCase() !==
    "false";
  const registerPayment =
    (process.env.DOLIBARR_REGISTER_PAYMENT ?? "true").trim().toLowerCase() !==
    "false";
  const closeOrder =
    (process.env.DOLIBARR_CLOSE_ORDER ?? "true").trim().toLowerCase() !==
    "false";
  const syncThirdParty =
    (process.env.DOLIBARR_SYNC_THIRDPARTY ?? "true").trim().toLowerCase() !==
    "false";
  const orderExtrafields =
    (process.env.DOLIBARR_ORDER_EXTRAFIELDS ?? "true").trim().toLowerCase() !==
    "false";
  const meseroIdField = (process.env.DOLIBARR_MESERO_ID_FIELD ?? "mesero_id").trim();
  const meseroNameField = (
    process.env.DOLIBARR_MESERO_NAME_FIELD ?? "mesero_nombre"
  ).trim();
  const tipProductId = Number(process.env.DOLIBARR_TIP_PRODUCT_ID ?? 0);

  const productMapResult = parseJsonRecord(process.env.DOLIBARR_PRODUCT_MAP, {});
  const userMapResult = parseJsonRecord(process.env.DOLIBARR_USER_MAP, {});
  const paymentModeResult = parseJsonRecord(
    process.env.DOLIBARR_PAYMENT_MODE_MAP,
    {}
  );

  return {
    apiUrl,
    apiKey,
    socid,
    warehouseId,
    bankAccountId,
    enabled,
    validateOrder,
    createInvoice,
    registerPayment,
    closeOrder,
    syncThirdParty,
    orderExtrafields,
    meseroIdField,
    meseroNameField,
    tipProductId,
    productMap: productMapResult.value,
    productMapError: productMapResult.error,
    userMap: userMapResult.value,
    userMapError: userMapResult.error,
    paymentModeMap: paymentModeResult.value,
    paymentModeMapError: paymentModeResult.error,
  };
}

function logPrefix(ctx: LogCtx) {
  const attempt = ctx.attempt > 0 ? `#${ctx.attempt}` : "";
  const stage = ctx.stage ? `[${ctx.stage}]` : "";
  return `[${new Date().toISOString()}][dolibarr-sync][${ctx.requestId}${attempt}]${stage}`;
}

function logInfo(ctx: LogCtx, message: string, data?: unknown) {
  if (data === undefined) {
    console.log(`${logPrefix(ctx)} ${message}`);
  } else {
    console.log(`${logPrefix(ctx)} ${message}`, data);
  }
}

function logError(ctx: LogCtx, message: string, data?: unknown) {
  if (data === undefined) {
    console.error(`${logPrefix(ctx)} ${message}`);
  } else {
    console.error(`${logPrefix(ctx)} ${message}`, data);
  }
}

function preview(value: unknown, max = 2000): string {
  let text: string;
  if (typeof value === "string") {
    text = value;
  } else {
    try {
      text = JSON.stringify(value);
    } catch {
      text = String(value);
    }
  }
  if (text === undefined) return "undefined";
  return text.length > max ? `${text.slice(0, max)}… (${text.length} chars)` : text;
}

class DolibarrHttpError extends Error {
  status: number;
  body: unknown;
  stage: string;
  method: string;
  path: string;

  constructor(args: {
    status: number;
    body: unknown;
    stage: string;
    method: string;
    path: string;
    message: string;
  }) {
    super(args.message);
    this.name = "DolibarrHttpError";
    this.status = args.status;
    this.body = args.body;
    this.stage = args.stage;
    this.method = args.method;
    this.path = args.path;
  }

  get retryable() {
    return this.status === 408 || this.status === 429 || this.status >= 500;
  }
}

class DolibarrStepError extends Error {
  stage: string;
  retryable: boolean;

  constructor(stage: string, message: string, retryable = false) {
    super(message);
    this.name = "DolibarrStepError";
    this.stage = stage;
    this.retryable = retryable;
  }
}

function isRetryable(err: unknown) {
  if (err instanceof DolibarrHttpError) return err.retryable;
  if (err instanceof DolibarrStepError) return err.retryable;
  return true;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function toLine(input: {
  desc: string;
  subprice: number;
  qty: number;
  tva_tx: number;
  fk_product: number;
  product_type: number;
  ref_ext: string;
}): DolibarrOrderLine {
  return {
    desc: input.desc,
    subprice: round2(input.subprice),
    qty: input.qty,
    tva_tx: input.tva_tx,
    fk_product: input.fk_product,
    product_type: input.product_type,
    remise_percent: 0,
    localtax1_tx: 0,
    localtax2_tx: 0,
    info_bits: 0,
    fk_remise_except: 0,
    price_base_type: "HT",
    date_start: "",
    date_end: "",
    rang: 0,
    special_code: 0,
    fk_parent_line: 0,
    fk_fournprice: 0,
    pa_ht: 0,
    label: "",
    array_options: {},
    fk_unit: 0,
    origin: "",
    origin_id: 0,
    multicurrency_subprice: 0,
    ref_ext: input.ref_ext,
  };
}

function buildOrderLines(
  payload: DolibarrSyncPayload,
  cfg: Config
) {
  const refExt = `SERVITOTAL-${payload.orderId}`;
  const rawTax = Number(payload.taxRate);
  const taxPercent = Number.isFinite(rawTax)
    ? rawTax > 1
      ? rawTax
      : rawTax * 100
    : 0;
  const tvaTx = round2(taxPercent);

  let linesWithoutProduct = 0;

  const lines: DolibarrOrderLine[] = payload.items.map((item, index) => {
    const fromItem = Number(item.dolibarrProductId) || 0;
    const fromMap = Number(cfg.productMap[item.platilloId]) || 0;
    const mapped = fromItem || fromMap;
    const fkProduct =
      Number.isFinite(mapped) && mapped > 0 ? Math.trunc(mapped) : 0;

    if (!fkProduct) linesWithoutProduct += 1;

    const desc = item.notas?.trim()
      ? `${item.nombre} — ${item.notas.trim()}`
      : item.nombre;

    return toLine({
      desc,
      subprice: Number(item.precioUnitario),
      qty: Number(item.cantidad),
      tva_tx: tvaTx,
      fk_product: fkProduct,
      product_type: 0,
      ref_ext: `${refExt}-L${index + 1}`,
    });
  });

  if (Number(payload.tipAmount) > 0) {
    const tipProductId =
      Number.isFinite(cfg.tipProductId) && cfg.tipProductId > 0
        ? Math.trunc(cfg.tipProductId)
        : 0;
    lines.push(
      toLine({
        desc: "Propina",
        subprice: Number(payload.tipAmount),
        qty: 1,
        tva_tx: 0,
        fk_product: tipProductId,
        product_type: 1,
        ref_ext: `${refExt}-TIP`,
      })
    );
  }

  return { refExt, lines, linesWithoutProduct, taxPercent };
}

async function dolibarrRequest<T = unknown>(
  cfg: Config,
  path: string,
  init: RequestInit,
  ctx: LogCtx
): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const startedAt = Date.now();
  const bodyPreview =
    typeof init.body === "string" ? preview(init.body) : undefined;

  logInfo(
    ctx,
    `→ ${method} ${cfg.apiUrl}${path}`,
    bodyPreview ? { body: bodyPreview } : undefined
  );

  let res: Response;
  try {
    res = await fetch(`${cfg.apiUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        DOLAPIKEY: cfg.apiKey,
        ...(init.headers ?? {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    logError(
      ctx,
      `✗ Error de red/timeout hacia Dolibarr (${method} ${path})`,
      err instanceof Error ? `${err.name}: ${err.message}` : err
    );
    throw err;
  }

  const text = await res.text();
  const duration = Date.now() - startedAt;
  logInfo(ctx, `← HTTP ${res.status} en ${duration}ms`, preview(text));

  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!res.ok) {
    const message = `Dolibarr HTTP ${res.status} en ${ctx.stage ?? path}: ${preview(
      text,
      500
    )}`;
    logError(ctx, `✗ ${message}`, { status: res.status, body });
    throw new DolibarrHttpError({
      status: res.status,
      body,
      stage: ctx.stage ?? path,
      method,
      path,
      message,
    });
  }

  return body as T;
}

async function probeDolibarr(cfg: Config, ctx: LogCtx) {
  logInfo(ctx, "Comprobando conectividad y permisos de lectura en Dolibarr...");
  await dolibarrRequest<unknown>(
    cfg,
    "/orders?limit=1",
    { method: "GET" },
    { ...ctx, stage: "healthcheck" }
  );
  logInfo(ctx, "Dolibarr accesible y API key válida para lectura de pedidos");
}

async function syncThirdPartyInfo(
  cfg: Config,
  payload: DolibarrSyncPayload,
  ctx: LogCtx
) {
  if (!cfg.syncThirdParty) return;

  const body: Record<string, string> = {};
  if (payload.restaurantName?.trim()) body.name = payload.restaurantName.trim();
  if (payload.restaurantAddress?.trim()) body.address = payload.restaurantAddress.trim();
  if (payload.restaurantPhone?.trim()) body.phone = payload.restaurantPhone.trim();
  if (payload.restaurantEmail?.trim()) body.email = payload.restaurantEmail.trim();

  if (Object.keys(body).length === 0) return;

  try {
    await dolibarrRequest(
      cfg,
      `/thirdparties/${cfg.socid}`,
      { method: "PUT", body: JSON.stringify(body) },
      { ...ctx, stage: "thirdparty" }
    );
    logInfo(ctx, "Información del restaurante actualizada en el tercero de Dolibarr", {
      socid: cfg.socid,
    });
  } catch (err) {
    logError(
      ctx,
      "No se pudo actualizar el tercero; se continúa con el pedido",
      err instanceof Error ? err.message : err
    );
  }
}

function resolveWaiter(cfg: Config, payload: DolibarrSyncPayload): WaiterInfo {
  const uid = (payload.meseroId || "").trim() || undefined;
  const mapped = uid ? Number(cfg.userMap[uid]) : 0;
  const dolibarrUserId =
    Number.isFinite(mapped) && mapped > 0 ? Math.trunc(mapped) : null;

  return {
    uid,
    name: payload.meseroNombre?.trim() || undefined,
    dolibarrUserId,
  };
}

function extractInvoiceId(order: DolibarrOrder | null): number | null {
  if (!order?.linkedObjectsIds || typeof order.linkedObjectsIds !== "object") {
    return null;
  }

  for (const key of ["facture", "invoice", "commande_facture"]) {
    const value = order.linkedObjectsIds[key];
    const candidate = Array.isArray(value) ? value[0] : value;
    if (!candidate) continue;

    if (typeof candidate === "number") {
      if (Number.isInteger(candidate) && candidate > 0) return candidate;
      continue;
    }

    if (typeof candidate === "object") {
      const obj = candidate as Record<string, unknown>;
      const directId = Number(obj.id);
      if (Number.isInteger(directId) && directId > 0) return directId;

      // Dolibarr devuelve a veces { facture: { "1": "1" } }
      const firstKey = Object.keys(obj)[0];
      const keyId = Number(firstKey);
      if (Number.isInteger(keyId) && keyId > 0) return keyId;
      continue;
    }

    const id = Number(candidate);
    if (Number.isInteger(id) && id > 0) return id;
  }

  return null;
}

async function findExistingOrder(
  cfg: Config,
  refExt: string,
  ctx: LogCtx
): Promise<DolibarrOrder | null> {
  logInfo(ctx, `Buscando pedido existente con ref_ext="${refExt}"...`);
  try {
    const order = await dolibarrRequest<DolibarrOrder>(
      cfg,
      `/orders/ref_ext/${encodeURIComponent(refExt)}`,
      { method: "GET" },
      { ...ctx, stage: "lookup" }
    );
    logInfo(ctx, "Pedido existente encontrado; NO se creará otro", {
      id: order?.id,
      status: order?.status,
      ref: order?.ref,
      ref_ext: order?.ref_ext,
      billed: order?.billed,
    });
    return order;
  } catch (err) {
    if (err instanceof DolibarrHttpError && err.status === 404) {
      logInfo(ctx, "No existe pedido previo; se procederá a crearlo");
      return null;
    }
    throw err;
  }
}

async function fetchOrder(cfg: Config, orderId: number, ctx: LogCtx) {
  return dolibarrRequest<DolibarrOrder>(
    cfg,
    `/orders/${orderId}`,
    { method: "GET" },
    { ...ctx, stage: "fetch-order" }
  );
}

async function getOrderExtrafieldNames(
  cfg: Config,
  ctx: LogCtx
): Promise<Set<string>> {
  try {
    const list = await dolibarrRequest<unknown>(
      cfg,
      "/setup/extrafields?elementtype=commande&limit=200",
      { method: "GET" },
      { ...ctx, stage: "extrafields" }
    );
    const names = new Set<string>();

    if (Array.isArray(list)) {
      for (const item of list) {
        if (typeof item === "string") {
          names.add(item);
        } else if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          const name = obj.name ?? obj.attrname ?? obj.code ?? obj.param;
          if (typeof name === "string") names.add(name);
        }
      }
    } else if (list && typeof list === "object") {
      // Dolibarr devuelve { commande: { mesero_id: {...}, ... } }
      for (const element of Object.values(list as Record<string, unknown>)) {
        if (!element || typeof element !== "object") continue;
        for (const [name, def] of Object.entries(
          element as Record<string, unknown>
        )) {
          if (typeof name === "string") names.add(name);
          if (def && typeof def === "object") {
            const obj = def as Record<string, unknown>;
            const alt = obj.name ?? obj.attrname ?? obj.code;
            if (typeof alt === "string") names.add(alt);
          }
        }
      }
    }

    return names;
  } catch (err) {
    logError(
      ctx,
      "No se pudieron consultar los extrafields de pedidos; se omite array_options",
      err instanceof Error ? err.message : err
    );
    return new Set();
  }
}

async function createOrder(
  cfg: Config,
  payload: DolibarrSyncPayload,
  refExt: string,
  waiter: WaiterInfo,
  ctx: LogCtx
): Promise<number> {
  const closedAt = new Date(payload.closedAt).getTime();
  const date = Math.floor(
    (Number.isFinite(closedAt) ? closedAt : Date.now()) / 1000
  );

  const note = [
    "Servitotal POS",
    payload.restaurantName,
    `Pedido ${payload.orderId}`,
    `Mesa ${payload.mesaNumero}`,
    `Pago: ${payload.paymentMethod}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const privateNote = [
    `Mesero: ${waiter.name || "No asignado"}`,
    `Firestore UID: ${waiter.uid || "—"}`,
    `Dolibarr user: ${waiter.dolibarrUserId ?? "usuario API (sin mapeo)"}`,
  ].join(" · ");

  const body: Record<string, unknown> = {
    socid: cfg.socid,
    date,
    type: 0,
    ref_ext: refExt,
    note_public: note,
    note_private: privateNote,
  };

  if (cfg.orderExtrafields && (waiter.dolibarrUserId || waiter.name)) {
    const definitions = await getOrderExtrafieldNames(cfg, ctx);
    const hasBoth =
      definitions.has(cfg.meseroIdField) &&
      definitions.has(cfg.meseroNameField);

    if (hasBoth) {
      body.array_options = {
        [cfg.meseroIdField]: waiter.dolibarrUserId ?? 0,
        [cfg.meseroNameField]: waiter.name ?? "",
      };
      logInfo(ctx, "Extrafields de mesero incluidos en el pedido", {
        fieldId: cfg.meseroIdField,
        fieldName: cfg.meseroNameField,
        dolibarrUserId: waiter.dolibarrUserId,
      });
    } else {
      logInfo(
        ctx,
        `Extrafields de mesero no configurados (${cfg.meseroIdField}, ${cfg.meseroNameField}); se usa solo note_private`
      );
    }
  }

  logInfo(ctx, "Creando pedido en Dolibarr (POST /orders)", {
    socid: cfg.socid,
    socidType: typeof cfg.socid,
    date,
    refExt,
    waiter,
    body,
  });

  const created = await dolibarrRequest<number | DolibarrOrder>(
    cfg,
    "/orders",
    { method: "POST", body: JSON.stringify(body) },
    { ...ctx, stage: "create-order" }
  );

  const orderId = typeof created === "number" ? created : Number(created?.id);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new Error(
      `Dolibarr respondió a POST /orders pero no devolvió un ID válido. Respuesta: ${preview(
        created
      )}`
    );
  }

  logInfo(ctx, `Pedido creado correctamente en Dolibarr con ID ${orderId}`, {
    orderId,
    response: created,
  });

  return orderId;
}

async function ensureLines(
  cfg: Config,
  orderId: number,
  lines: DolibarrOrderLine[],
  ctx: LogCtx
) {
  logInfo(ctx, `Consultando líneas actuales del pedido ${orderId}...`);
  const existingLines = await dolibarrRequest<Array<{ ref_ext?: string }>>(
    cfg,
    `/orders/${orderId}/lines`,
    { method: "GET" },
    { ...ctx, stage: "get-lines" }
  );

  const existingRefs = new Set(
    (Array.isArray(existingLines) ? existingLines : [])
      .map((line) => line.ref_ext)
      .filter(Boolean) as string[]
  );

  logInfo(ctx, `Líneas ya existentes en Dolibarr: ${existingRefs.size}`, {
    existingRefs: Array.from(existingRefs),
  });

  let added = 0;
  let skipped = 0;

  for (const line of lines) {
    if (existingRefs.has(line.ref_ext)) {
      skipped += 1;
      logInfo(ctx, `Línea ya existente, se omite: ${line.ref_ext}`);
      continue;
    }

    logInfo(ctx, `Añadiendo línea ${line.ref_ext} al pedido ${orderId}`, {
      desc: line.desc,
      qty: line.qty,
      subprice: line.subprice,
      tva_tx: line.tva_tx,
      fk_product: line.fk_product,
      product_type: line.product_type,
    });

    await dolibarrRequest(
      cfg,
      `/orders/${orderId}/lines`,
      { method: "POST", body: JSON.stringify(line) },
      { ...ctx, stage: `add-line:${line.ref_ext}` }
    );

    added += 1;
    logInfo(ctx, `Línea ${line.ref_ext} añadida correctamente`);
  }

  logInfo(ctx, "Resumen de líneas", {
    orderId,
    total: lines.length,
    added,
    skipped,
  });

  return { added, skipped };
}

async function validateOrder(cfg: Config, orderId: number, ctx: LogCtx) {
  logInfo(ctx, `Validando pedido ${orderId} (POST /orders/${orderId}/validate)`, {
    idwarehouse: cfg.warehouseId,
  });

  try {
    await dolibarrRequest(
      cfg,
      `/orders/${orderId}/validate`,
      {
        method: "POST",
        body: JSON.stringify({
          idwarehouse: cfg.warehouseId,
          notrigger: 0,
        }),
      },
      { ...ctx, stage: "validate-order" }
    );
    logInfo(ctx, `Pedido ${orderId} validado correctamente`);
    return true;
  } catch (err) {
    if (err instanceof DolibarrHttpError && err.status === 304) {
      logInfo(ctx, `Pedido ${orderId} ya estaba validado (HTTP 304)`);
      return true;
    }
    throw err;
  }
}

async function findExistingInvoice(
  cfg: Config,
  orderId: number,
  invoiceRefExt: string,
  ctx: LogCtx
): Promise<DolibarrInvoice | null> {
  logInfo(ctx, `Buscando factura existente con ref_ext="${invoiceRefExt}"...`);
  try {
    const invoice = await dolibarrRequest<DolibarrInvoice>(
      cfg,
      `/invoices/ref_ext/${encodeURIComponent(invoiceRefExt)}`,
      { method: "GET" },
      { ...ctx, stage: "invoice-lookup" }
    );
    logInfo(ctx, "Factura existente encontrada por ref_ext", {
      id: invoice?.id,
      ref: invoice?.ref,
      status: invoice?.status,
      paye: invoice?.paye,
    });
    return invoice;
  } catch (err) {
    if (!(err instanceof DolibarrHttpError) || err.status !== 404) {
      throw err;
    }
  }

  const order = await fetchOrder(cfg, orderId, ctx);
  const linkedInvoiceId = extractInvoiceId(order);

  if (linkedInvoiceId) {
    logInfo(ctx, "Factura existente encontrada por vínculo del pedido", {
      invoiceId: linkedInvoiceId,
    });
    return dolibarrRequest<DolibarrInvoice>(
      cfg,
      `/invoices/${linkedInvoiceId}`,
      { method: "GET" },
      { ...ctx, stage: "invoice-fetch-linked" }
    );
  }

  if (Number(order.billed ?? 0) === 1) {
    throw new DolibarrStepError(
      "invoice-lookup",
      "El pedido ya está facturado en Dolibarr, pero no se pudo resolver el ID de la factura. Revisa el vínculo del pedido para evitar duplicados.",
      false
    );
  }

  logInfo(ctx, "No existe factura previa para este pedido");
  return null;
}

async function ensureInvoice(
  cfg: Config,
  orderId: number,
  payload: DolibarrSyncPayload,
  ctx: LogCtx
) {
  const invoiceRefExt = `SERVITOTAL-INV-${payload.orderId}`;
  let invoice = await findExistingInvoice(cfg, orderId, invoiceRefExt, ctx);

  if (!invoice) {
    logInfo(ctx, "Creando factura desde el pedido con POST /invoices/createfromorder", {
      orderId,
    });
    const created = await dolibarrRequest<DolibarrInvoice | number>(
      cfg,
      `/invoices/createfromorder/${orderId}`,
      { method: "POST", body: JSON.stringify({}) },
      { ...ctx, stage: "invoice-create" }
    );

    const invoiceId =
      typeof created === "number" ? created : Number(created?.id);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      throw new DolibarrStepError(
        "invoice-create",
        `Dolibarr no devolvió un ID de factura válido: ${preview(created)}`,
        false
      );
    }

    try {
      await dolibarrRequest(
        cfg,
        `/invoices/${invoiceId}`,
        {
          method: "PUT",
          body: JSON.stringify({ ref_ext: invoiceRefExt }),
        },
        { ...ctx, stage: "invoice-ref-ext" }
      );
      logInfo(ctx, "ref_ext de factura actualizado", {
        invoiceId,
        invoiceRefExt,
      });
    } catch (err) {
      logError(
        ctx,
        "No se pudo guardar ref_ext en la factura; se usará el vínculo del pedido",
        err instanceof Error ? err.message : err
      );
    }

    invoice = await dolibarrRequest<DolibarrInvoice>(
      cfg,
      `/invoices/${invoiceId}`,
      { method: "GET" },
      { ...ctx, stage: "invoice-fetch-new" }
    );
  }

  const invoiceId = Number(invoice.id);
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
    throw new DolibarrStepError(
      "invoice",
      "No se pudo resolver el ID de la factura",
      false
    );
  }

  const statusBefore = Number(invoice.status ?? invoice.statut ?? 0);
  let validated = statusBefore >= 1;

  if (!validated) {
    logInfo(ctx, `Validando factura ${invoiceId}`, {
      idwarehouse: cfg.warehouseId,
    });
    try {
      await dolibarrRequest(
        cfg,
        `/invoices/${invoiceId}/validate`,
        {
          method: "POST",
          body: JSON.stringify({
            idwarehouse: cfg.warehouseId,
            notrigger: 0,
          }),
        },
        { ...ctx, stage: "invoice-validate" }
      );
      validated = true;
    } catch (err) {
      if (err instanceof DolibarrHttpError && err.status === 304) {
        validated = true;
      } else {
        throw err;
      }
    }
  }

  const finalInvoice = await dolibarrRequest<DolibarrInvoice>(
    cfg,
    `/invoices/${invoiceId}`,
    { method: "GET" },
    { ...ctx, stage: "invoice-fetch-final" }
  );

  const totalTtc = Number(finalInvoice.total_ttc);
  if (!Number.isFinite(totalTtc)) {
    throw new DolibarrStepError(
      "invoice",
      `La factura ${invoiceId} no devolvió total_ttc válido`,
      false
    );
  }

  const paid =
    Number(finalInvoice.paye ?? 0) === 1 ||
    Number(finalInvoice.status ?? finalInvoice.statut ?? 0) >= 2;

  try {
    await dolibarrRequest(
      cfg,
      `/orders/${orderId}/setinvoiced`,
      { method: "POST", body: JSON.stringify({}) },
      { ...ctx, stage: "set-invoiced" }
    );
    logInfo(ctx, "Pedido marcado como facturado en Dolibarr", { orderId });
  } catch (err) {
    logError(
      ctx,
      "No se pudo marcar el pedido como facturado; la factura ya existe",
      err instanceof Error ? err.message : err
    );
  }

  logInfo(ctx, "Factura lista", {
    invoiceId,
    ref: finalInvoice.ref,
    totalTtc,
    paid,
    validated,
  });

  return {
    invoiceId,
    invoiceRef: finalInvoice.ref,
    totalTtc,
    paid,
    validated,
  };
}

function resolvePaymentModeCode(paymentMethod: string): string | null {
  const method = paymentMethod.trim().toLowerCase();
  if (["efectivo", "cash", "liq"].includes(method)) return "LIQ";
  if (["tarjeta", "card", "cb"].includes(method)) return "CB";
  if (["transferencia", "transfer", "vir"].includes(method)) return "VIR";
  return null;
}

async function resolvePaymentModeId(
  cfg: Config,
  paymentMethod: string,
  ctx: LogCtx
): Promise<{ id: number; code: string }> {
  const envId = Number(cfg.paymentModeMap[paymentMethod]);
  const code = resolvePaymentModeCode(paymentMethod);

  if (Number.isInteger(envId) && envId > 0) {
    return { id: envId, code: code ?? String(envId) };
  }

  if (!code) {
    throw new DolibarrStepError(
      "payment-mode",
      `No hay mapeo para el método de pago "${paymentMethod}"`,
      false
    );
  }

  const types = await dolibarrRequest<Array<{ id?: number | string; code?: string }>>(
    cfg,
    "/setup/dictionary/payment_types?limit=100",
    { method: "GET" },
    { ...ctx, stage: "payment-types" }
  );

  const match = (Array.isArray(types) ? types : []).find(
    (item) => String(item.code ?? "").toUpperCase() === code
  );
  const id = Number(match?.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new DolibarrStepError(
      "payment-mode",
      `No se encontró la forma de pago ${code} en Dolibarr`,
      false
    );
  }

  return { id, code };
}

async function ensurePayment(
  cfg: Config,
  payload: DolibarrSyncPayload,
  invoice: {
    invoiceId: number;
    totalTtc: number;
    paid: boolean;
  },
  ctx: LogCtx
) {
  if (invoice.paid) {
    logInfo(ctx, "La factura ya está pagada; se omite el registro del pago");
    return { paymentId: null, skipped: true };
  }

  const existingPayments = await dolibarrRequest<Array<{ id?: number | string }>>(
    cfg,
    `/invoices/${invoice.invoiceId}/payments`,
    { method: "GET" },
    { ...ctx, stage: "payment-lookup" }
  );

  if (Array.isArray(existingPayments) && existingPayments.length > 0) {
    const existingId = Number(existingPayments[0]?.id);
    logInfo(ctx, "La factura ya tiene pagos registrados; se omite", {
      existingId: Number.isInteger(existingId) ? existingId : null,
    });
    return {
      paymentId: Number.isInteger(existingId) ? existingId : null,
      skipped: true,
    };
  }

  if (!Number.isInteger(cfg.bankAccountId) || cfg.bankAccountId <= 0) {
    throw new DolibarrStepError(
      "payment-config",
      "DOLIBARR_BANK_ACCOUNT_ID no está configurado",
      false
    );
  }

  await dolibarrRequest(
    cfg,
    `/bankaccounts/${cfg.bankAccountId}`,
    { method: "GET" },
    { ...ctx, stage: "bank-account" }
  );

  const paymentMode = await resolvePaymentModeId(
    cfg,
    payload.paymentMethod,
    ctx
  );

  const closedAt = new Date(payload.closedAt).getTime();
  const datepaye = Math.floor(
    (Number.isFinite(closedAt) ? closedAt : Date.now()) / 1000
  );

  const body = {
    arrayofamounts: {
      [String(invoice.invoiceId)]: {
        amount: invoice.totalTtc.toFixed(2),
        multicurrency_amount: "",
      },
    },
    datepaye,
    paymentid: paymentMode.id,
    closepaidinvoices: "yes",
    accountid: cfg.bankAccountId,
    comment: `Servitotal · Pedido ${payload.orderId} · Mesero ${
      payload.meseroNombre || "No asignado"
    }`,
    ref_ext: `SERVITOTAL-PAY-${payload.orderId}`,
  };

  logInfo(ctx, "Registrando pago en Dolibarr (POST /invoices/paymentsdistributed)", {
    invoiceId: invoice.invoiceId,
    totalTtc: invoice.totalTtc,
    paymentMode,
    accountid: cfg.bankAccountId,
    datepaye,
  });

  const created = await dolibarrRequest<number | { id?: number | string }>(
    cfg,
    "/invoices/paymentsdistributed",
    { method: "POST", body: JSON.stringify(body) },
    { ...ctx, stage: "payment-create" }
  );

  const paymentId =
    typeof created === "number" ? created : Number(created?.id);

  logInfo(ctx, "Pago registrado", {
    paymentId: Number.isInteger(paymentId) ? paymentId : null,
    invoiceId: invoice.invoiceId,
  });

  return {
    paymentId: Number.isInteger(paymentId) ? paymentId : null,
    skipped: false,
  };
}

async function closeOrderIfNeeded(cfg: Config, orderId: number, ctx: LogCtx) {
  if (!cfg.closeOrder) return false;

  try {
    await dolibarrRequest(
      cfg,
      `/orders/${orderId}/close`,
      {
        method: "POST",
        body: JSON.stringify({ notrigger: 0 }),
      },
      { ...ctx, stage: "close-order" }
    );
    logInfo(ctx, `Pedido ${orderId} cerrado correctamente`);
    return true;
  } catch (err) {
    if (err instanceof DolibarrHttpError && err.status === 304) {
      logInfo(ctx, `Pedido ${orderId} ya estaba cerrado`);
      return true;
    }
    logError(
      ctx,
      "No se pudo cerrar el pedido; la venta ya está pagada",
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

function statusFromProgress(progress: SyncProgress): DolibarrSyncStatus {
  if (progress.steps.payment) return "fully_paid";
  if (progress.steps.invoiceValidated) return "invoiced";
  if (progress.steps.orderValidated) return "synced_order_only";
  return "failed";
}

async function syncOnce(
  cfg: Config,
  payload: DolibarrSyncPayload,
  ctx: LogCtx,
  progress: SyncProgress
) {
  const { refExt, lines, linesWithoutProduct, taxPercent } = buildOrderLines(
    payload,
    cfg
  );

  logInfo(ctx, "Payload transformado para Dolibarr", {
    refExt,
    orderId: payload.orderId,
    itemCount: payload.items.length,
    lineCount: lines.length,
    linesWithoutProduct,
    taxPercent,
    waiter: {
      uid: payload.meseroId,
      name: payload.meseroNombre,
    },
  });

  await probeDolibarr(cfg, ctx);
  await syncThirdPartyInfo(cfg, payload, ctx);

  const waiter = resolveWaiter(cfg, payload);
  logInfo(ctx, "Mapeo de mesero", {
    firestoreUid: waiter.uid,
    name: waiter.name,
    dolibarrUserId: waiter.dolibarrUserId,
    fallback: waiter.dolibarrUserId ? "mapeado" : "usuario API",
  });

  const existing = await findExistingOrder(cfg, refExt, ctx);
  const created = !existing;

  let orderId: number;
  let statusBefore = 0;

  if (existing) {
    orderId = Number(existing.id);
    statusBefore = Number(existing.status ?? existing.statut ?? 0);

    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new DolibarrStepError(
        "order",
        `Dolibarr devolvió un pedido existente sin ID válido: ${preview(existing)}`,
        false
      );
    }

    logInfo(ctx, "Reutilizando pedido existente", { orderId, statusBefore });
  } else {
    orderId = await createOrder(cfg, payload, refExt, waiter, ctx);
    logInfo(ctx, "Estado del pedido recién creado: borrador", {
      orderId,
      statusBefore,
    });
  }

  progress.orderId = orderId;
  progress.steps.order = true;

  if (created || statusBefore === 0) {
    await ensureLines(cfg, orderId, lines, ctx);
    progress.steps.lines = true;
  } else {
    progress.steps.lines = true;
    logInfo(ctx, "El pedido ya estaba validado; se omite la creación de líneas", {
      orderId,
      statusBefore,
    });
  }

  let validated = statusBefore === 1 || statusBefore === 2;

  if (cfg.validateOrder && !validated) {
    validated = await validateOrder(cfg, orderId, ctx);
  } else if (!cfg.validateOrder) {
    logInfo(
      ctx,
      "DOLIBARR_VALIDATE_ORDER=false: el pedido queda en borrador y no se facturará"
    );
  }

  if (validated) {
    progress.steps.orderValidated = true;
  } else {
    return {
      status: "synced_order_only" as DolibarrSyncStatus,
      orderId,
      refExt,
      created,
      validated,
      linesWithProduct: lines.filter((line) => line.fk_product > 0).length,
      linesWithoutProduct,
      steps: progress.steps,
    };
  }

  if (!cfg.createInvoice) {
    logInfo(ctx, "DOLIBARR_CREATE_INVOICE=false: se detiene antes de facturar");
    return {
      status: "synced_order_only" as DolibarrSyncStatus,
      orderId,
      refExt,
      created,
      validated,
      linesWithProduct: lines.filter((line) => line.fk_product > 0).length,
      linesWithoutProduct,
      steps: progress.steps,
    };
  }

  const invoice = await ensureInvoice(cfg, orderId, payload, ctx);
  progress.invoiceId = invoice.invoiceId;
  progress.invoiceRef = invoice.invoiceRef;
  progress.steps.invoice = true;
  progress.steps.invoiceValidated = invoice.validated;

  if (!cfg.registerPayment) {
    logInfo(
      ctx,
      "DOLIBARR_REGISTER_PAYMENT=false: factura validada sin registrar pago"
    );
    return {
      status: "invoiced" as DolibarrSyncStatus,
      orderId,
      invoiceId: invoice.invoiceId,
      invoiceRef: invoice.invoiceRef,
      refExt,
      created,
      validated,
      linesWithProduct: lines.filter((line) => line.fk_product > 0).length,
      linesWithoutProduct,
      steps: progress.steps,
    };
  }

  const payment = await ensurePayment(cfg, payload, invoice, ctx);
  progress.paymentId = payment.paymentId ?? undefined;

  const finalInvoice = await dolibarrRequest<DolibarrInvoice>(
    cfg,
    `/invoices/${invoice.invoiceId}`,
    { method: "GET" },
    { ...ctx, stage: "invoice-after-payment" }
  );
  const paid =
    Number(finalInvoice.paye ?? 0) === 1 ||
    Number(finalInvoice.status ?? finalInvoice.statut ?? 0) >= 2;

  progress.steps.payment = paid;
  progress.steps.orderClosed = paid
    ? await closeOrderIfNeeded(cfg, orderId, ctx)
    : false;

  const status = statusFromProgress(progress);
  logInfo(ctx, "Sincronización completada", {
    status,
    orderId,
    invoiceId: invoice.invoiceId,
    paymentId: progress.paymentId,
    steps: progress.steps,
  });

  return {
    status,
    orderId,
    invoiceId: invoice.invoiceId,
    invoiceRef: invoice.invoiceRef,
    paymentId: progress.paymentId,
    refExt,
    created,
    validated,
    linesWithProduct: lines.filter((line) => line.fk_product > 0).length,
    linesWithoutProduct,
    steps: progress.steps,
  };
}

export async function GET() {
  const cfg = readConfig();
  const response = {
    enabled: cfg.enabled,
    configured: Boolean(cfg.apiUrl && cfg.apiKey && cfg.socid > 0),
    apiUrl: cfg.apiUrl || null,
    apiKeyPresent: Boolean(cfg.apiKey),
    socid: cfg.socid,
    socidType: typeof cfg.socid,
    validateOrders: cfg.validateOrder,
    createInvoice: cfg.createInvoice,
    registerPayment: cfg.registerPayment,
    closeOrder: cfg.closeOrder,
    syncThirdParty: cfg.syncThirdParty,
    warehouseId: cfg.warehouseId,
    bankAccountId: cfg.bankAccountId || null,
    productMapKeys: Object.keys(cfg.productMap).length,
    userMapKeys: Object.keys(cfg.userMap).length,
    paymentModeKeys: Object.keys(cfg.paymentModeMap).length,
    productMapError: cfg.productMapError ?? null,
    userMapError: cfg.userMapError ?? null,
    paymentModeMapError: cfg.paymentModeMapError ?? null,
    nodeEnv: process.env.NODE_ENV ?? null,
  };

  console.log("[dolibarr-sync][diagnostics] Configuración actual:", response);
  return NextResponse.json(response);
}

export async function POST(req: Request) {
  const requestId = `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const baseCtx: LogCtx = { requestId, attempt: 0 };

  logInfo(baseCtx, "Petición recibida en /api/sync-dolibarr");

  const authedUser = await verifyFirebaseIdToken(req);
  if (!authedUser) {
    logError(baseCtx, "Petición rechazada: falta un Firebase ID Token válido");
    return NextResponse.json(
      {
        ok: false,
        requestId,
        status: "failed",
        error: "Sesión no válida. Inicia sesión de nuevo para sincronizar.",
      },
      { status: 401 }
    );
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch (err) {
    logError(baseCtx, "No se pudo leer el body de la petición", err);
    return NextResponse.json(
      { ok: false, requestId, status: "failed", error: "No se pudo leer el body" },
      { status: 400 }
    );
  }

  logInfo(baseCtx, "JSON recibido del frontend", preview(rawBody, 4000));

  let payload: DolibarrSyncPayload;
  try {
    payload = JSON.parse(rawBody) as DolibarrSyncPayload;
  } catch (err) {
    logError(
      baseCtx,
      "JSON inválido recibido del frontend",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      {
        ok: false,
        status: "failed",
        requestId,
        error: `JSON inválido: ${err instanceof Error ? err.message : "parse error"}`,
        received: preview(rawBody, 1000),
      },
      { status: 400 }
    );
  }

  const cfg = readConfig();

  logInfo(baseCtx, "Configuración Dolibarr leída", {
    enabled: cfg.enabled,
    apiUrl: cfg.apiUrl || "(vacía)",
    apiKeyPresent: Boolean(cfg.apiKey),
    socid: cfg.socid,
    socidType: typeof cfg.socid,
    warehouseId: cfg.warehouseId,
    bankAccountId: cfg.bankAccountId,
    validateOrder: cfg.validateOrder,
    createInvoice: cfg.createInvoice,
    registerPayment: cfg.registerPayment,
    closeOrder: cfg.closeOrder,
    syncThirdParty: cfg.syncThirdParty,
    userMapKeys: Object.keys(cfg.userMap).length,
    paymentModeKeys: Object.keys(cfg.paymentModeMap).length,
    productMapKeys: Object.keys(cfg.productMap).length,
    productMapError: cfg.productMapError ?? null,
    userMapError: cfg.userMapError ?? null,
    paymentModeMapError: cfg.paymentModeMapError ?? null,
  });

  for (const [name, message] of [
    ["DOLIBARR_PRODUCT_MAP", cfg.productMapError],
    ["DOLIBARR_USER_MAP", cfg.userMapError],
    ["DOLIBARR_PAYMENT_MODE_MAP", cfg.paymentModeMapError],
  ] as const) {
    if (message) {
      logError(baseCtx, `${name} inválido; se usará un mapa vacío`, message);
    }
  }

  if (!cfg.enabled) {
    const error =
      "Sincronización deshabilitada: DOLIBARR_SYNC_ENABLED no es exactamente 'true'";
    logError(baseCtx, error);
    return NextResponse.json(
      {
        ok: false,
        status: "skipped",
        requestId,
        disabled: true,
        error,
        currentValue: process.env.DOLIBARR_SYNC_ENABLED ?? null,
      },
      { status: 503 }
    );
  }

  const missing = [
    !cfg.apiUrl ? "DOLIBARR_API_URL" : null,
    !cfg.apiKey ? "DOLIBARR_API_KEY" : null,
    !(cfg.socid > 0) ? "DOLIBARR_SOCID" : null,
  ].filter(Boolean);

  if (missing.length > 0) {
    const error = `Configuración incompleta. Faltan o son inválidas: ${missing.join(
      ", "
    )}`;
    logError(baseCtx, error, { missing });
    return NextResponse.json(
      { ok: false, status: "failed", requestId, error, missing },
      { status: 500 }
    );
  }

  if (!Number.isInteger(cfg.socid) || cfg.socid <= 0) {
    const error = `DOLIBARR_SOCID inválido (${preview(
      process.env.DOLIBARR_SOCID
    )}). Debe ser el rowid numérico de un tercero cliente.`;
    logError(baseCtx, error);
    return NextResponse.json(
      { ok: false, status: "failed", requestId, error, socidType: typeof cfg.socid },
      { status: 500 }
    );
  }

  const hasInvalidItem =
    !payload?.orderId ||
    typeof payload.orderId !== "string" ||
    !Array.isArray(payload.items) ||
    payload.items.length === 0 ||
    payload.items.some(
      (item) =>
        !item?.nombre ||
        !Number.isFinite(Number(item.cantidad)) ||
        Number(item.cantidad) <= 0 ||
        !Number.isFinite(Number(item.precioUnitario)) ||
        Number(item.precioUnitario) < 0
    );

  if (hasInvalidItem) {
    const error =
      "Payload inválido: orderId debe ser string e items debe contener al menos una línea válida";
    logError(baseCtx, error, { payload });
    return NextResponse.json(
      { ok: false, status: "failed", requestId, error, payload: preview(payload) },
      { status: 400 }
    );
  }

  let lastError: unknown = null;
  let attemptsMade = 0;
  const progress = emptyProgress();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    attemptsMade = attempt;
    const ctx: LogCtx = { requestId, attempt };

    logInfo(ctx, `Iniciando intento ${attempt}/${MAX_ATTEMPTS}`);

    try {
      const result = await syncOnce(cfg, payload, ctx, progress);
      const status = result.status;
      logInfo(ctx, "Intento completado", result);
      const httpStatus = status === "fully_paid" ? 200 : 207;
      return NextResponse.json(
        {
          ok: status === "fully_paid",
          partial: status !== "fully_paid",
          requestId,
          ...result,
          attempts: attempt,
        },
        { status: httpStatus }
      );
    } catch (err) {
      lastError = err;
      logError(
        ctx,
        `Intento ${attempt}/${MAX_ATTEMPTS} falló`,
        err instanceof Error
          ? { name: err.name, message: err.message }
          : { error: err }
      );

      if (!isRetryable(err) || attempt === MAX_ATTEMPTS) {
        logError(
          ctx,
          isRetryable(err)
            ? "Se agotaron los reintentos"
            : "Error no reintentable; se detienen los reintentos"
        );
        break;
      }

      const delay = 400 * 3 ** (attempt - 1);
      logInfo(ctx, `Esperando ${delay}ms antes de reintentar...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  const status = statusFromProgress(progress);
  const failedStep =
    lastError instanceof DolibarrHttpError
      ? lastError.stage
      : lastError instanceof DolibarrStepError
      ? lastError.stage
      : undefined;

  logError(baseCtx, "SINCRONIZACIÓN FINALIZADA CON ERROR", {
    status,
    attemptsMade,
    failedStep,
    error: lastError instanceof Error ? lastError.message : lastError,
    steps: progress.steps,
  });

  const baseResponse = {
    ok: false,
    partial: status !== "failed",
    status,
    requestId,
    orderId: progress.orderId,
    invoiceId: progress.invoiceId,
    invoiceRef: progress.invoiceRef,
    paymentId: progress.paymentId,
    steps: progress.steps,
    failedStep,
    error:
      lastError instanceof Error
        ? lastError.message
        : "Error desconocido al sincronizar con Dolibarr",
    attempts: attemptsMade,
  };

  if (lastError instanceof DolibarrHttpError) {
    return NextResponse.json(
      {
        ...baseResponse,
        dolibarrStatus: lastError.status,
        dolibarrBody: lastError.body,
      },
      { status: status === "failed" ? 502 : 207 }
    );
  }

  return NextResponse.json(baseResponse, {
    status: status === "failed" ? 502 : 207,
  });
}
