import { NextResponse } from "next/server";
import { Resend } from "resend";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseToken";

export async function POST(req: Request) {
  try {
    const authedUser = await verifyFirebaseIdToken(req);
    if (!authedUser?.email) {
      return NextResponse.json(
        { error: "Sesión no válida para enviar el correo de bienvenida." },
        { status: 401 }
      );
    }

    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      console.error("[API send-welcome] Falta RESEND_API_KEY en el servidor.");
      return NextResponse.json(
        { error: "Error de configuración: falta RESEND_API_KEY." },
        { status: 500 }
      );
    }

    const { name, planName } = await req.json().catch(() => ({}));
    const email = authedUser.email;

    const resend = new Resend(apiKey);
    const from =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      "Servitotal <onboarding@resend.dev>";
    const origin = (req.headers.get("origin") || "").trim();
    const appUrl = (
      origin ||
      process.env.APP_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, "");

    const { data, error } = await resend.emails.send({
      from,
      to: [email],
      subject: "¡Bienvenido a Servitotal! Confirmación de Suscripción 🎉",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #e85d04;">¡Hola, ${name || "Administrador"}!</h1>
          <p>Gracias por suscribirte a <strong>Servitotal</strong>.</p>
          <p>Tu plan <strong>${planName || "PRO"}</strong> ya se encuentra totalmente activo.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p>Ya puedes acceder a tu consola de administración para configurar el menú de tu restaurante y dar de alta a tu equipo de meseros.</p>
          <a href="${appUrl}/login" style="background-color: #e85d04; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block; margin-top: 10px;">Ir a mi cuenta</a>
        </div>
      `,
    });

    if (error) {
      console.error("[API send-welcome] Error retornado por Resend:", error);
      return NextResponse.json(
        { error: error.message || "Resend rechazó el correo de bienvenida." },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, data });
  } catch (err: any) {
    console.error("Error en API send-welcome:", err);
    return NextResponse.json(
      { error: err?.message || "Error al enviar el correo" },
      { status: 500 }
    );
  }
}