import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRODUCT_LIMIT = 100;

type DolibarrProduct = {
  id?: number | string;
  ref?: string;
  label?: string;
  description?: string;
  price?: number | string;
  status?: number | string;
  tosell?: number | string;
  array_options?: Record<string, unknown>;
};

type MenuDoc = {
  docId: string;
  fields: Record<string, unknown>;
};

function readCategoryMap(): Record<string, string> {
  try {
    const raw = JSON.parse(process.env.DOLIBARR_CATEGORY_MAP ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function log(step: string, message: string, data?: unknown) {
  const line = `[${new Date().toISOString()}][menu-sync][${step}] ${message}`;
  if (data === undefined) {
    console.log(line);
  } else {
    console.log(line, data);
  }
}

function logError(step: string, message: string, data?: unknown) {
  const line = `[${new Date().toISOString()}][menu-sync][${step}] ${message}`;
  if (data === undefined) {
    console.error(line);
  } else {
    console.error(line, data);
  }
}

function parseFirestoreValue(value: unknown): unknown {
  if (!value || typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  if ("stringValue" in obj) return obj.stringValue;
  if ("integerValue" in obj) return Number(obj.integerValue);
  if ("doubleValue" in obj) return Number(obj.doubleValue);
  if ("booleanValue" in obj) return obj.booleanValue;
  if ("nullValue" in obj) return null;
  if ("mapValue" in obj) {
    const fields = (obj.mapValue as { fields?: Record<string, unknown> })?.fields;
    return Object.fromEntries(
      Object.entries(fields ?? {}).map(([key, val]) => [
        key,
        parseFirestoreValue(val),
      ])
    );
  }
  if ("arrayValue" in obj) {
    const values = (obj.arrayValue as { values?: unknown[] })?.values ?? [];
    return values.map(parseFirestoreValue);
  }
  return null;
}

function parseFields(fields: Record<string, unknown> | undefined) {
  return Object.fromEntries(
    Object.entries(fields ?? {}).map(([key, value]) => [
      key,
      parseFirestoreValue(value),
    ])
  );
}

async function firestoreRequest(
  projectId: string,
  token: string,
  path: string,
  init: RequestInit = {}
) {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!res.ok) {
    throw new Error(
      `Firestore HTTP ${res.status}: ${
        typeof body === "string" ? body.slice(0, 300) : JSON.stringify(body).slice(0, 300)
      }`
    );
  }

  return body as Record<string, unknown>;
}

async function listMenu(
  projectId: string,
  token: string,
  restaurantId: string
): Promise<MenuDoc[]> {
  const body = await firestoreRequest(
    projectId,
    token,
    `/restaurants/${encodeURIComponent(restaurantId)}/menu?pageSize=300`
  );

  const documents = Array.isArray(body.documents) ? body.documents : [];
  return documents.map((doc: any) => {
    const name = String(doc.name ?? "");
    const docId = name.split("/").pop() ?? "";
    return {
      docId,
      fields: parseFields(doc.fields),
    };
  });
}

function toFirestoreFields(input: {
  name: string;
  description: string;
  price: number;
  category: string;
  available: boolean;
  dolibarrProductId: number;
}) {
  return {
    name: { stringValue: input.name },
    description: { stringValue: input.description },
    price: { doubleValue: input.price },
    category: { stringValue: input.category },
    available: { booleanValue: input.available },
    dolibarrProductId: { integerValue: String(input.dolibarrProductId) },
  };
}

async function upsertMenuDoc(
  projectId: string,
  token: string,
  restaurantId: string,
  docId: string,
  fields: ReturnType<typeof toFirestoreFields>,
  existing: boolean
) {
  const basePath = `/restaurants/${encodeURIComponent(restaurantId)}/menu/${encodeURIComponent(docId)}`;
  const mask = [
    "name",
    "description",
    "price",
    "category",
    "available",
    "dolibarrProductId",
  ]
    .map((field) => `updateMask.fieldPaths=${field}`)
    .join("&");

  await firestoreRequest(
    projectId,
    token,
    existing ? `${basePath}?${mask}` : basePath,
    {
      method: "PATCH",
      body: JSON.stringify({ fields }),
    }
  );
}

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json(
      { ok: false, error: "Falta el token de Firebase del administrador." },
      { status: 401 }
    );
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Token de Firebase vacío." },
      { status: 401 }
    );
  }

  const restaurantId = new URL(req.url).searchParams.get("restaurantId");
  if (!restaurantId) {
    return NextResponse.json(
      { ok: false, error: "Falta el parámetro restaurantId." },
      { status: 400 }
    );
  }

  const apiUrl = (process.env.DOLIBARR_API_URL ?? "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.DOLIBARR_API_KEY ?? "").trim();
  const projectId = (process.env.FIREBASE_PROJECT_ID ?? "servitotal-d813f").trim();

  if (!apiUrl || !apiKey) {
    return NextResponse.json(
      { ok: false, error: "Dolibarr no está configurado en el servidor." },
      { status: 500 }
    );
  }

  try {
    log("start", "Sincronizando catálogo de Dolibarr", {
      restaurantId,
      projectId,
    });

    const productsRes = await fetch(
      `${apiUrl}/products?limit=${PRODUCT_LIMIT}`,
      {
        method: "GET",
        headers: {
          DOLAPIKEY: apiKey,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    const productsText = await productsRes.text();
    let productsBody: unknown = null;
    try {
      productsBody = productsText ? JSON.parse(productsText) : null;
    } catch {
      productsBody = productsText;
    }

    if (!productsRes.ok) {
      logError("dolibarr", "Error consultando productos", {
        status: productsRes.status,
        body: productsBody,
      });
      return NextResponse.json(
        {
          ok: false,
          error: `Dolibarr HTTP ${productsRes.status}`,
          details: productsBody,
        },
        { status: 502 }
      );
    }

    const products = Array.isArray(productsBody)
      ? (productsBody as DolibarrProduct[])
      : [];
    const categoryMap = readCategoryMap();

    const transformed = products
      .map((product) => {
        const dolibarrProductId = Number(product.id);
        if (!Number.isInteger(dolibarrProductId) || dolibarrProductId <= 0) {
          return null;
        }

        const ref = String(product.ref ?? "");
        const category =
          categoryMap[ref] ??
          categoryMap[String(dolibarrProductId)] ??
          "Alimentos";

        const price = Number(product.price ?? 0);
        return {
          name: String(product.label || product.ref || `Producto ${dolibarrProductId}`),
          description: String(product.description ?? ""),
          price: Number.isFinite(price) ? price : 0,
          category,
          available:
            Number(product.status ?? 1) === 1 &&
            Number(product.tosell ?? 1) !== 0,
          dolibarrProductId,
        };
      })
      .filter(Boolean) as Array<{
      name: string;
      description: string;
      price: number;
      category: string;
      available: boolean;
      dolibarrProductId: number;
    }>;

    const existingMenu = await listMenu(projectId, token, restaurantId);
    const byProductId = new Map<
      number,
      { docId: string; fields: Record<string, unknown> }
    >();

    for (const doc of existingMenu) {
      const productId = Number(doc.fields.dolibarrProductId);
      if (Number.isInteger(productId) && productId > 0) {
        byProductId.set(productId, doc);
      }
    }

    let created = 0;
    let updated = 0;

    for (const product of transformed) {
      const existing = byProductId.get(product.dolibarrProductId);
      const docId = existing?.docId ?? `dolibarr-${product.dolibarrProductId}`;
      const fields = toFirestoreFields(product);

      await upsertMenuDoc(
        projectId,
        token,
        restaurantId,
        docId,
        fields,
        Boolean(existing)
      );

      if (existing) {
        updated += 1;
      } else {
        created += 1;
      }
    }

    log("done", "Catálogo sincronizado", {
      restaurantId,
      total: transformed.length,
      created,
      updated,
    });

    return NextResponse.json({
      ok: true,
      restaurantId,
      total: transformed.length,
      created,
      updated,
      source: "dolibarr",
    });
  } catch (err) {
    logError(
      "fatal",
      "Falló la sincronización de menú",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Error desconocido al sincronizar el menú.",
      },
      { status: 500 }
    );
  }
}
