"use client";

import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHeader } from "@/components/ui/PageHeader";

const TEAM = [
  {
    name: "Zaira",
    initials: "Z",
    role: "UX y producto",
    description:
      "Investigación con restaurantes, flujos de operación y diseño de la interfaz.",
    tags: ["UX/UI", "Producto"],
  },
  {
    name: "Amauri",
    initials: "A",
    role: "Arquitectura y desarrollo",
    description:
      "Implementación con Next.js, Firestore y Stripe. Integración con el ERP y despliegue.",
    tags: ["Frontend", "Cloud"],
  },
];

export default function NosotrosPage() {
  return (
    <PublicLayout>
      <PageHeader
        eyebrow="Nosotros"
        title="Un proyecto escolar con una operación real detrás"
        description="Servitotal nació para resolver el descontrol de una hora pico, no para llenar una presentación."
      />

      <section className="section section--muted">
        <div className="container">
          <div className="project-story">
            <div>
              <h2 className="section__title section__title--left">Cómo empezó</h2>
              <p className="project-story__text">
                El proyecto se desarrolló en el Instituto Tecnológico de Puebla
                para la materia de Negocios Electrónicos I. Partimos de una
                operación real: meseros anotando en papel, caja recalculando
                cuentas y dueños sin visibilidad del turno.
              </p>
              <p className="project-story__text">
                La primera versión resolvió mesas y comandas. Después se
                integraron caja, reportes, accesos por rol y la sincronización
                con AureusERP para ventas, facturas, personal e inventario.
              </p>
            </div>

            <aside className="project-facts" aria-label="Ficha del proyecto">
              <div className="project-facts__item">
                <span className="project-facts__label">Institución</span>
                <span className="project-facts__value">ITP · Puebla</span>
              </div>
              <div className="project-facts__item">
                <span className="project-facts__label">Materia</span>
                <span className="project-facts__value">Negocios Electrónicos I</span>
              </div>
              <div className="project-facts__item">
                <span className="project-facts__label">Enfoque</span>
                <span className="project-facts__value">POS y operación de restaurantes</span>
              </div>
            </aside>
          </div>

          <figure className="photo-band">
            <img
              src="/images/project-desk.webp"
              alt="Escritorio con laptop y notas de trabajo del proyecto"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              data-source="stand-in"
              data-subject="project workspace"
            />
          </figure>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__header">
            <span className="badge badge--neutral">Equipo</span>
            <h2 className="section__title">Quién lo construyó</h2>
          </div>

          <div className="team-grid">
            {TEAM.map((member) => (
              <article key={member.name} className="team-card">
                <div className="team-card__avatar" aria-hidden="true">
                  {member.initials}
                </div>
                <div>
                  <h3 className="team-card__name">{member.name}</h3>
                  <p className="team-card__role">{member.role}</p>
                  <p className="team-card__description">{member.description}</p>
                  <div className="team-card__tags">
                    {member.tags.map((tag) => (
                      <span key={tag} className="badge badge--neutral">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
