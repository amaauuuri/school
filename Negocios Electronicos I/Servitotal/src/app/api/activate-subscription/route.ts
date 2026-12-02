import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getPlanByKey } from "@/lib/plans";
import { getAdminDb } from "@/lib/integrations/firebaseAdmin";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key ? new Stripe(key) : null;
}

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status });
}

export async function POST(req: Request) {
  const stripe = getStripe();
  if (!stripe) {
    return fail(503, "La pasarela de pago no está configurada.");
  }

  const authedUser = await verifyFirebaseIdToken(req);
  if (!authedUser) {
    return fail(401, "Sesión no válida. Inicia sesión de nuevo.");
  }

  let body: { sessionId?: string } | null = null;
  try {
    body = (await req.json()) as { sessionId?: string };
  } catch {
    return fail(400, "Solicitud inválida.");
  }

  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!sessionId) {
    return fail(400, "Falta el identificador de la sesión de pago.");
  }

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["subscription"],
    });
  } catch (err) {
    console.error("[activate-subscription] Stripe retrieve error:", err);
    return fail(502, "No se pudo consultar la sesión de pago.");
  }

  if (session.metadata?.userId !== authedUser.uid) {
    return fail(403, "La sesión de pago no pertenece a tu cuenta.");
  }

  if (session.status !== "complete") {
    return fail(402, "El pago aún no se ha completado.");
  }

  const subscription =
    session.subscription && typeof session.subscription === "object"
      ? (session.subscription as Stripe.Subscription)
      : null;

  const paymentOk =
    session.payment_status === "paid" ||
    session.payment_status === "no_payment_required" ||
    subscription?.status === "active" ||
    subscription?.status === "trialing";

  if (!paymentOk) {
    return fail(402, "Stripe todavía no confirma el pago de la suscripción.");
  }

  const planId = session.metadata?.planId ?? "";
  const plan = getPlanByKey(planId);

  if (!planId || plan.key !== planId) {
    return fail(400, "El plan de la sesión de pago no es válido.");
  }

  const db = getAdminDb();
  if (!db) {
    return fail(
      503,
      "Falta configurar Firebase Admin en el servidor para activar la suscripción."
    );
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;

  const updatedAt = new Date().toISOString();

  try {
    await db.doc(`restaurants/${authedUser.uid}`).set(
      {
        status: "SUBSCRIBED",
        planId: plan.key,
        ...(customerId ? { stripeCustomerId: customerId } : {}),
        ...(subscription?.id ? { stripeSubscriptionId: subscription.id } : {}),
        updatedAt,
      },
      { merge: true }
    );

    await db.doc(`users/${authedUser.uid}`).set(
      {
        subscriptionStatus: "SUBSCRIBED",
        planId: plan.key,
      },
      { merge: true }
    );
  } catch (err) {
    console.error("[activate-subscription] Firestore update error:", err);
    return fail(500, "El pago se confirmó, pero no se pudo activar la suscripción.");
  }

  return NextResponse.json({
    ok: true,
    plan: {
      key: plan.key,
      name: plan.name,
      price: plan.price,
      tableLimit: plan.tableLimit,
    },
    subscriptionId: subscription?.id ?? null,
    customerId,
  });
}
