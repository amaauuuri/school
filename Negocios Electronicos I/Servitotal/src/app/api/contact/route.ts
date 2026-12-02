import { NextResponse } from "next/server";
import { Resend } from "resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTACT_EMAIL =
  process.env.CONTACT_EMAIL?.trim() || "servi.tootal@gmail.com";

const RATE_LIMIT = 4;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  return (
    forwarded.split(",")[0].trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = attempts.get(ip);

  if (!entry || entry.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }

  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { ok: false, error: "Demasiados mensajes. Intenta de nuevo más tarde." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Solicitud inválida." },
      { status: 400 }
    );
  }

  // Honeypot: un humano no llena este campo.
  if (String(body?.website ?? "").trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  const name = String(body?.name ?? "").trim().slice(0, 120);
  const email = String(body?.email ?? "").trim().slice(0, 200);
  const phone = String(body?.phone ?? "").trim().slice(0, 50);
  const restaurantName = String(body?.restaurantName ?? "").trim().slice(0, 160);
  const message = String(body?.message ?? "").trim().slice(0, 5000);

  if (
    !name ||
    !message ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return NextResponse.json(
      { ok: false, error: "Revisa tu nombre, correo y mensaje." },
      { status: 422 }
    );
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error: `El formulario no está configurado. Escríbenos a ${CONTACT_EMAIL}.`,
      },
      { status: 503 }
    );
  }

  const resend = new Resend(apiKey);
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "Servitotal <onboarding@resend.dev>";

  try {
    const { data, error } = await resend.emails.send({
      from,
      to: [CONTACT_EMAIL],
      subject: `Contacto Servitotal · ${restaurantName || name}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #e85d04; margin-top: 0;">Nuevo mensaje de contacto</h2>
          <table cellpadding="6" cellspacing="0" style="border-collapse: collapse; width: 100%;">
            <tr><td style="font-weight: bold;">Nombre</td><td>${escapeHtml(name)}</td></tr>
            <tr><td style="font-weight: bold;">Correo</td><td>${escapeHtml(email)}</td></tr>
            ${phone ? `<tr><td style="font-weight: bold;">Teléfono</td><td>${escapeHtml(phone)}</td></tr>` : ""}
            ${restaurantName ? `<tr><td style="font-weight: bold;">Restaurante</td><td>${escapeHtml(restaurantName)}</td></tr>` : ""}
          </table>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="white-space: pre-wrap; line-height: 1.6;">${escapeHtml(message)}</p>
        </div>
      `,
    });

    if (error) {
      console.error("[contact] Resend error:", error);
      return NextResponse.json(
        {
          ok: false,
          error: `No pudimos enviar el mensaje. Escríbenos a ${CONTACT_EMAIL}.`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    console.error("[contact] Error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: `No pudimos enviar el mensaje. Escríbenos a ${CONTACT_EMAIL}.`,
      },
      { status: 500 }
    );
  }
}
