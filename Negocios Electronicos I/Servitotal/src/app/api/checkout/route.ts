import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getPlanByKey } from "@/lib/plans";

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Falta STRIPE_SECRET_KEY en las variables de entorno.");
  }
  return new Stripe(key, { apiVersion: "2022-11-15" as any });
}

export async function POST(req: Request) {
  try {
    const stripe = getStripe();
    const { planId, userId, userEmail } = await req.json();

    if (!planId || !userId) {
      return NextResponse.json(
        { error: "Faltan parámetros requeridos (planId, userId)" },
        { status: 400 }
      );
    }

    const plan = getPlanByKey(planId);
    const origin = req.headers.get("origin") || "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "mxn",
            product_data: {
              name: `Servitotal ${plan.name}`,
              description: `Suscripción mensual al plan ${plan.name} de Servitotal`,
            },
            unit_amount: plan.amountCents,
            recurring: {
              interval: "month",
            },
          },
          quantity: 1,
        },
      ],
      mode: "subscription",
      success_url: `${origin}/precios/success?session_id={CHECKOUT_SESSION_ID}&plan=${plan.key}`,
      cancel_url: `${origin}/servicios`,
      customer_email: userEmail || undefined,
      metadata: {
        userId,
        planId: plan.key,
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    console.error("Stripe Session Error:", err);
    return NextResponse.json(
      { error: err.message || "Error al crear la sesión de pago en Stripe" },
      { status: 500 }
    );
  }
}
