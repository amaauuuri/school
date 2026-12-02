"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuth } from "@/lib/AuthContext";
import { FEATURES } from "@/lib/content";
import { PLANS } from "@/lib/plans";

export default function ServiciosPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  async function handleSelectPlan(planId: string) {
    setCheckoutError(null);

    if (!user) {
      router.push(`/registro?plan=${planId}`);
      return;
    }

    if (!user.emailVerified) {
      router.push("/admin/menu");
      return;
    }

    setLoadingPlan(planId);

    try {
      const token = await user.getIdToken();

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId }),
      });

      const data = await res.json().catch(() => null);

      if (res.ok && data?.ok && data.url) {
        window.location.assign(data.url);
        return;
      }

      setCheckoutError(
        data?.message ||
          "No pudimos iniciar el pago. Intenta de nuevo o escríbenos a servi.tootal@gmail.com."
      );
    } catch (err) {
      console.error("Checkout error:", err);
      setCheckoutError(
        "No pudimos conectar con la pasarela de pago. Revisa tu conexión e inténtalo de nuevo."
      );
    } finally {
      setLoadingPlan(null);
    }
  }

  return (
    <PublicLayout>
      <PageHeader
        eyebrow="Servicios"
        title="Un POS para operar y cobrar sin fricción"
        description="Mesas, comandas y caja con una sola fuente de datos. Elige el plan según el tamaño de tu salón."
      />

      <section className="section">
        <div className="container split-feature">
          <div className="split-feature__copy">
            <span className="badge badge--primary">Para quién es</span>
            <h2 className="section__title section__title--left">
              Para restaurantes con mesas, no para un mostrador
            </h2>
            <p className="section__subtitle">
              Si tu equipo toma comandas en el salón y cierra cuentas al final,
              este flujo está hecho para ti. No necesitas hardware especial ni
              una app aparte.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" size={16} />
                Cafeterías y restaurantes de barrio.
              </li>
              <li>
                <Icon name="check" size={16} />
                Equipos de 2 a 10 personas por turno.
              </li>
              <li>
                <Icon name="check" size={16} />
                Operación con mesas, propinas y cierre de caja.
              </li>
            </ul>
          </div>
          <figure className="photo-frame">
            <img
              src="/images/restaurant-detail.webp"
              alt="Terraza de restaurante con mesas preparadas"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              data-source="stand-in"
              data-subject="restaurant terrace"
            />
          </figure>
        </div>
      </section>

      <section className="section section--muted">
        <div className="container">
          <div className="section__header">
            <h2 className="section__title">Qué incluye</h2>
            <p className="section__subtitle">
              Funciones concretas para el turno, no una lista de promesas.
            </p>
          </div>

          <div className="feature-grid feature-grid--six">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="feature-tile">
                <div className="feature-tile__icon" aria-hidden="true">
                  <Icon name={feature.icon} size={22} />
                </div>
                <h3 className="feature-tile__title">{feature.title}</h3>
                <p className="feature-tile__desc">{feature.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__header">
            <span className="badge badge--success">Planes</span>
            <h2 className="section__title">Precios claros</h2>
            <p className="section__subtitle">
              Precios mensuales en MXN, más IVA. Cancela cuando quieras.
            </p>
          </div>

          <div className="pricing-photo-strip">
            {[
              {
                src: "/images/restaurant-tables.webp",
                alt: "Mesas preparadas en un restaurante",
              },
              {
                src: "/images/dining-room.webp",
                alt: "Platillo servido durante el servicio",
              },
              {
                src: "/images/menu-coffee.webp",
                alt: "Cafés servidos en una mesa",
              },
            ].map((photo) => (
              <figure key={photo.src} className="photo-frame">
                <img
                  src={photo.src}
                  alt={photo.alt}
                  width={1200}
                  height={800}
                  loading="lazy"
                  decoding="async"
                  data-source="stand-in"
                  data-subject="restaurant operation"
                />
              </figure>
            ))}
          </div>

          {checkoutError && (
            <div
              className="inline-alert inline-alert--error"
              role="alert"
              style={{ marginBottom: "1rem" }}
            >
              <Icon name="alert" size={18} />
              <p style={{ margin: 0 }}>{checkoutError}</p>
            </div>
          )}

          <div className="pricing-grid">
            {PLANS.map((plan) => (
              <article
                key={plan.key}
                className={`pricing-card ${plan.highlighted ? "pricing-card--highlighted" : ""}`}
              >
                {plan.highlighted && (
                  <span className="pricing-card__badge">Recomendado</span>
                )}
                <h3 className="pricing-card__name">{plan.name}</h3>
                <p className="pricing-card__description">{plan.description}</p>
                <div className="pricing-card__price">
                  ${plan.price.toLocaleString("es-MX")}
                  <span> / mes</span>
                </div>
                <div className="pricing-card__limit">{plan.tableLimit} mesas activas</div>
                <ul className="pricing-card__features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Icon name="check" size={15} />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  variant={plan.highlighted ? "primary" : "outline"}
                  block
                  size="lg"
                  onClick={() => handleSelectPlan(plan.key)}
                  disabled={loadingPlan !== null}
                  aria-busy={loadingPlan === plan.key}
                >
                  {loadingPlan === plan.key
                    ? "Procesando..."
                    : `Elegir ${plan.name}`}
                </Button>
              </article>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
