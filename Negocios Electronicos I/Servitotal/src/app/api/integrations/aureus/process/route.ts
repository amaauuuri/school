import { NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/integrations/aureus/config";
import { processOutbox } from "@/lib/integrations/outboxServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface ProcessBody {
  limit?: number;
  restaurantId?: string;
}

async function handle(req: Request) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json(
      { ok: false, error: "No autorizado. Configura CRON_SECRET." },
      { status: 401 }
    );
  }

  let body: ProcessBody = {};
  if (req.method === "POST") {
    try {
      body = (await req.json()) as ProcessBody;
    } catch {
      body = {};
    }
  }

  const url = new URL(req.url);
  const restaurantId =
    (typeof body.restaurantId === "string" && body.restaurantId.trim()) ||
    (url.searchParams.get("restaurantId") ?? "").trim() ||
    undefined;
  const limit = Number(
    body.limit ?? url.searchParams.get("limit") ?? 25
  );

  try {
    const summary = await processOutbox({ restaurantId, limit });
    const httpStatus = summary.disabled ? 503 : 200;

    return NextResponse.json(
      {
        ok: !summary.disabled,
        ...summary,
        timestamp: new Date().toISOString(),
      },
      { status: httpStatus }
    );
  } catch (err) {
    console.error("[aureus-process] Error inesperado:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Error inesperado al procesar la cola.",
      },
      { status: 500 }
    );
  }
}

export const GET = handle;
export const POST = handle;
