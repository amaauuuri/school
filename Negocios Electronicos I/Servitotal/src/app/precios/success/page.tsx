"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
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

  const plan = getPlanByKey(searchParams.get("plan") || searchParams.get("planId"));
  const sessionId = searchParams.get("session_id");

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setStatus("error");
      setErrorMsg("Inicia sesión para activar tu suscripción.");
      return;
    }

    if (!sessionId) {
      setStatus("error");
      setErrorMsg("No encontramos la sesión de pago.");
      return;
    }

    async function activateSubscription() {
      setStatus("activating");
      try {
        const restaurantRef = doc(db, "restaurants", user!.uid);
        await updateDoc(restaurantRef, {
          status: "SUBSCRIBED",
          planId: plan.key,
          updatedAt: new Date().toISOString(),
        });

        const userRef = doc(db, "users", user!.uid);
        await updateDoc(userRef, {
          subscriptionStatus: "SUBSCRIBED",
          planId: plan.key,
        });

        try {
          await fetch("/api/send-welcome", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: user!.email,
              name: profile?.name || "Administrador",
              planName: plan.name,
            }),
          });
        } catch (mailErr) {
          console.error("No se pudo enviar el correo de bienvenida:", mailErr);
        }

        setStatus("success");
        setTimeout(() => {
          router.push("/dashboard/mesas");
        }, 3000);
      } catch (err: any) {
        console.error("Activation Error:", err);
        setStatus("error");
        setErrorMsg(err.message || "No se pudo activar la cuenta.");
      }
    }

    activateSubscription();
  }, [user, profile, authLoading, sessionId, plan.key, plan.name, router]);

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
              Tu cuenta quedó configurada con el plan <strong>{plan.name}</strong>.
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
            <Button variant="primary" block size="lg" onClick={() => router.push("/servicios")}>
              Volver a planes
            </Button>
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
