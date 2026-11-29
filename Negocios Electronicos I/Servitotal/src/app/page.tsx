"use client";

import { PublicLayout } from "@/components/layout/PublicLayout";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Icon } from "@/components/ui/Icon";
import { RestaurantFlowAnimation } from "@/components/landing/RestaurantFlowAnimation";
import { FEATURES, ROLE_FLOW } from "@/lib/content";

export default function HomePage() {
  return (
    <PublicLayout>
      <section className="hero hero--home">
        <div className="container hero__grid">
          <div className="hero__copy">
            <span className="badge badge--primary">POS para restaurantes</span>
            <h1 className="hero__title">Menos pasos entre la mesa y el cobro</h1>
            <p className="hero__subtitle">
              Comandas, caja y reportes en un mismo flujo. Diseñado para la hora
              pico, no para el demo.
            </p>
            <div className="hero__actions">
              <ButtonLink href="/registro" variant="primary" size="lg">
                Empezar
              </ButtonLink>
              <ButtonLink href="/servicios" variant="outline" size="lg">
                Ver planes
              </ButtonLink>
            </div>
            <p className="hero__note">
              Funciona en el navegador. Sin instalaciones ni servidores propios.
            </p>
          </div>

          <div className="hero__visual">
            <RestaurantFlowAnimation />
          </div>
        </div>
      </section>

      <section className="section section--muted">
        <div className="container">
          <div className="section__header">
            <span className="badge badge--neutral">Roles</span>
            <h2 className="section__title">Un sistema, cuatro formas de usarlo</h2>
            <p className="section__subtitle">
              La misma información para quien toma la orden, cobra y supervisa.
            </p>
          </div>

          <div className="role-grid">
            {ROLE_FLOW.map((role) => (
              <article key={role.label} className="role-card">
                <div className="role-card__icon" aria-hidden="true">
                  <Icon name={role.icon} size={24} />
                </div>
                <div className="role-card__body">
                  <span className="badge role-card__badge">{role.label}</span>
                  <h3 className="role-card__title">{role.title}</h3>
                  <p className="role-card__desc">{role.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__header section__header--split">
            <div>
              <span className="badge badge--neutral">Producto</span>
              <h2 className="section__title">Lo esencial, sin relleno</h2>
              <p className="section__subtitle">
                Las funciones que se usan en cada turno.
              </p>
            </div>
            <ButtonLink href="/servicios" variant="ghost">
              Ver todos los servicios
              <Icon name="arrow-right" size={16} />
            </ButtonLink>
          </div>

          <div className="feature-grid">
            {FEATURES.slice(0, 3).map((feature) => (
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

      <section className="section section--muted">
        <div className="container split-feature">
          <div className="split-feature__copy">
            <span className="badge badge--primary">La hora pico</span>
            <h2 className="section__title section__title--left">
              La misma mesa para todo el equipo
            </h2>
            <p className="section__subtitle">
              Cuando el salón se llena, cada comanda perdida es una venta que se
              enfría. Mesa, comanda y caja comparten el mismo estado.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" size={16} />
                El mesero y la caja ven los mismos cambios.
              </li>
              <li>
                <Icon name="check" size={16} />
                IVA y propina se calculan al cobrar.
              </li>
              <li>
                <Icon name="check" size={16} />
                Funciona en el navegador, sin instalar apps.
              </li>
            </ul>
          </div>
          <figure className="photo-frame">
            <img
              src="/images/dining-room.webp"
              alt="Platillo servido en una mesa durante el servicio"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              data-source="stand-in"
              data-subject="restaurant service"
            />
          </figure>
        </div>
      </section>

      <section className="section">
        <div className="container split-feature split-feature--reverse">
          <div className="split-feature__copy">
            <span className="badge badge--neutral">Sin instalar nada</span>
            <h2 className="section__title section__title--left">
              De la mesa al reporte
            </h2>
            <p className="section__subtitle">
              Abre una mesa, toma la orden y cobra. La venta queda en el
              historial del turno, lista para revisar propinas y platillos.
            </p>
            <div className="hero__actions">
              <ButtonLink href="/registro" variant="primary">
                Crear cuenta
              </ButtonLink>
              <ButtonLink href="/servicios" variant="outline">
                Ver planes
              </ButtonLink>
            </div>
          </div>
          <figure className="photo-frame">
            <img
              src="/images/restaurant-tables.webp"
              alt="Mesas preparadas en un restaurante antes del servicio"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              data-source="stand-in"
              data-subject="restaurant dining room"
            />
          </figure>
        </div>
      </section>
    </PublicLayout>
  );
}
