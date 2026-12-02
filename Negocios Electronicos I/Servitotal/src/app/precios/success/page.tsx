"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { initRestaurantIfNeeded } from "@/lib/firestoreService";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { getPlanByKey } from "@/lib/plans";

function SuccessPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, loading: authLoading } = useAuth();

  const [status, setStatus] = useState<"loading" | "activating" | "success" | "error">(
    "loading"
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const initialPlan = getPlanByKey(
    searchParams.get("plan") || searchParams.get("planId")
  );
  const [activePlan, setActivePlan] = useState(initialPlan);
  const sessionId = searchParams.get("session_id");

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setStatus("error");
      setErrorMsg("Inicia sesión para activar tu suscripción.");
      return;
    }

    if (!profile) {
      setStatus("error");
      setErrorMsg("No pudimos cargar tu perfil. Reintenta en unos segundos.");
      return;
    }

    if (!sessionId) {
      setStatus("error");
      setErrorMsg("No encontramos la sesión de pago.");
      return;
    }

    let redirectTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    async function activateSubscription() {
      setStatus("activating");
      setErrorMsg("");

      try {
        // Garantiza que el documento del restaurante exista antes de actualizarlo.
        // Es idempotente y seguro si FirestoreProvider también intenta crearlo.
        await initRestaurantIfNeeded(user!.uid, {
          name: profile!.name,
          email: profile!.email || user!.email || "",
          restaurantName: profile!.restaurantName || "Mi Restaurante",
          phone: profile!.phone,
        });

        const token = await user!.getIdToken();

        // El servidor consulta la sesión real en Stripe y solo entonces
        // actualiza Firestore con Firebase Admin. El plan NO se toma del URL.
        const activationRes = await fetch("/api/activate-subscription", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId }),
        });

        const activation = (await activationRes.json().catch(() => null)) as
          | {
              ok?: boolean;
              message?: string;
              plan?: { key?: string };
            }
          | null;

        if (!activationRes.ok || !activation?.ok) {
          throw new Error(
            activation?.message ||
              "No se pudo verificar el pago con Stripe."
          );
        }

        const serverPlan = getPlanByKey(activation.plan?.key ?? initialPlan.key);
        setActivePlan(serverPlan);

        try {
          await fetch("/api/send-welcome", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: profile!.name || "Administrador",
              planName: serverPlan.name,
            }),
          });
        } catch (mailErr) {
          // El correo es best-effort; no debe impedir la activación.
          console.error("No se pudo enviar el correo de bienvenida:", mailErr);
        }

        if (cancelled) return;
        setStatus("success");

        redirectTimer = setTimeout(() => {
          router.push("/dashboard/mesas");
        }, 3000);
      } catch (err) {
        console.error("Activation Error:", err);
        if (cancelled) return;
        setStatus("error");
        setErrorMsg(
          "No pudimos guardar tu suscripción. Reintenta la activación; no necesitas pagar de nuevo."
        );
      }
    }

    activateSubscription();

    return () => {
      cancelled = true;
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [
    user,
    profile,
    authLoading,
    sessionId,
    initialPlan.key,
    initialPlan.name,
    router,
    retryKey,
  ]);

  return (
    <div className="success-page">
      <div className="card card--elevated success-card" aria-live="polite">
        <div className="success-card__media">
          <img
            src="/images/restaurant-tables.webp"
            alt="Mesas preparadas en un restaurante"
            width={1200}
            height={800}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            data-source="stand-in"
            data-subject="restaurant dining room"
          />
        </div>

        {status === "loading" || status === "activating" ? (
          <>
            <span className="loading-state__spinner success-card__spinner" aria-hidden="true" />
            <h1 className="success-card__title">Activando tu cuenta</h1>
            <p className="text-muted">
              Estamos guardando tu plan y preparando el panel. No cierres esta
              página.
            </p>
          </>
        ) : status === "success" ? (
          <>
            <div className="success-card__icon success-card__icon--success" aria-hidden="true">
              <Icon name="check" size={34} strokeWidth={2.2} />
            </div>
            <h1 className="success-card__title">Suscripción activa</h1>
            <p className="text-muted">
              Tu cuenta quedó configurada con el plan <strong>{activePlan.name}</strong>.
              Te llevaremos a la consola en unos segundos.
            </p>
            <Button
              variant="primary"
              block
              size="lg"
              onClick={() => router.push("/dashboard/mesas")}
            >
              Ir a la consola
            </Button>
          </>
        ) : (
          <>
            <div className="success-card__icon success-card__icon--error" aria-hidden="true">
              <Icon name="alert" size={30} />
            </div>
            <h1 className="success-card__title">No pudimos activar la cuenta</h1>
            <p className="text-muted">{errorMsg}</p>
            <p className="text-sm text-muted">
              No necesitas pagar de nuevo. Reintenta la activación con la misma
              sesión de pago.
            </p>
            <div className="success-card__actions">
              <Button
                variant="primary"
                block
                size="lg"
                onClick={() => setRetryKey((key) => key + 1)}
              >
                Reintentar activación
              </Button>
              <Button
                variant="outline"
                block
                size="sm"
                onClick={() => router.push("/servicios")}
              >
                Volver a planes
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <PublicLayout>
      <Suspense
        fallback={
          <div className="success-page">
            <div className="text-muted">Cargando...</div>
          </div>
        }
      >
        <SuccessPageContent />
      </Suspense>
    </PublicLayout>
  );
}
