import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getPlanByKey } from "@/lib/plans";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUPPORT_EMAIL = "servi.tootal@gmail.com";

function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;

  // No fijar una apiVersion antigua: el SDK usa la versión con la que fue construido.
  return new Stripe(key);
}

function getAppUrl(req: Request) {
  const configured = (process.env.APP_URL || "").trim();
  const origin = (req.headers.get("origin") || "").trim();
  const isDev = process.env.NODE_ENV !== "production";

  // En desarrollo el navegador puede estar en 3000, 3001, etc.
  // Usar su origen evita redirigir a un puerto/origen distinto y perder la sesión.
  // El origen real del navegador es más confiable que un APP_URL mal
  // configurado en producción.
  const base = origin || configured || (isDev ? "http://localhost:3000" : "");

  return (base || "http://localhost:3000").replace(/\/+$/, "");
}

function requestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function fail(status: number, code: string, message: string, id: string) {
  return NextResponse.json(
    { ok: false, code, message, requestId: id },
    { status }
  );
}

export async function GET() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();

  return NextResponse.json({
    ok: true,
    configured: Boolean(key),
    mode: key?.startsWith("sk_live_")
      ? "live"
      : key?.startsWith("sk_test_")
      ? "test"
      : key
      ? "unknown"
      : null,
    publishableConfigured: Boolean(
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
    ),
    appUrl: process.env.APP_URL?.trim() || null,
  });
}

export async function POST(req: Request) {
  const id = requestId();
  const stripe = getStripe();

  if (!stripe) {
    console.error(
      `[checkout][${id}] STRIPE_SECRET_KEY no está presente en process.env`
    );
    return fail(
      503,
      "STRIPE_NOT_CONFIGURED",
      `El pago con tarjeta no está disponible en este momento. Intenta más tarde o escribe a ${SUPPORT_EMAIL}.`,
      id
    );
  }

  const authedUser = await verifyFirebaseIdToken(req);
  if (!authedUser) {
    return fail(
      401,
      "UNAUTHENTICATED",
      "Inicia sesión para contratar un plan.",
      id
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail(400, "INVALID_JSON", "No pudimos leer la solicitud de pago.", id);
  }

  const planId = String(body?.planId ?? "").trim();
  const userId = authedUser.uid;
  const userEmail = authedUser.email ?? "";

  if (!planId) {
    return fail(
      400,
      "MISSING_FIELDS",
      "Falta el plan que quieres contratar.",
      id
    );
  }

  const plan = getPlanByKey(planId);

  if (plan.key !== planId) {
    return fail(
      400,
      "INVALID_PLAN",
      "El plan seleccionado no es válido.",
      id
    );
  }

  const appUrl = getAppUrl(req);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "mxn",
            product_data: {
              name: `Servitotal ${plan.name}`,
              description: `Suscripción mensual al plan ${plan.name}`,
            },
            unit_amount: plan.amountCents,
            recurring: { interval: "month" },
          },
          quantity: 1,
        },
      ],
      success_url: `${appUrl}/precios/success?session_id={CHECKOUT_SESSION_ID}&plan=${plan.key}`,
      cancel_url: `${appUrl}/servicios`,
      customer_email: userEmail || undefined,
      client_reference_id: userId,
      metadata: {
        userId,
        planId: plan.key,
      },
      subscription_data: {
        metadata: {
          userId,
          planId: plan.key,
        },
      },
    });

    if (!session.url) {
      console.error(`[checkout][${id}] Stripe no devolvió session.url`, {
        sessionId: session.id,
      });
      return fail(
        502,
        "STRIPE_NO_URL",
        "No pudimos abrir la pasarela de pago. Intenta de nuevo.",
        id
      );
    }

    console.log(`[checkout][${id}] Checkout creado`, {
      sessionId: session.id,
      plan: plan.key,
      mode: session.livemode ? "live" : "test",
    });

    return NextResponse.json({
      ok: true,
      url: session.url,
      sessionId: session.id,
      requestId: id,
    });
  } catch (err: any) {
    console.error(`[checkout][${id}] Stripe error`, {
      type: err?.type,
      message: err?.message,
    });

    if (err?.type === "StripeAuthenticationError") {
      return fail(
        503,
        "STRIPE_AUTH_ERROR",
        `La configuración de pagos no es válida. Contacta a ${SUPPORT_EMAIL}.`,
        id
      );
    }

    if (err?.type === "StripeInvalidRequestError") {
      return fail(
        400,
        "STRIPE_REQUEST_ERROR",
        "No pudimos iniciar el pago con los datos proporcionados.",
        id
      );
    }

    return fail(
      502,
      "STRIPE_ERROR",
      "No pudimos conectar con la pasarela de pago. Intenta de nuevo.",
      id
    );
  }
}
