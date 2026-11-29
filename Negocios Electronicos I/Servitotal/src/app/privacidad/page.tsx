import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHeader } from "@/components/ui/PageHeader";

export default function PrivacidadPage() {
  return (
    <PublicLayout>
      <PageHeader
        eyebrow="Legal"
        title="Aviso de privacidad"
        description="Última actualización: noviembre de 2026."
        align="left"
      />

      <section className="section">
        <div className="container container--narrow">
          <article className="legal-card">
            <h2>1. Responsable de los datos</h2>
            <p>
              Servitotal es un proyecto académico desarrollado en el Instituto
              Tecnológico de Puebla para la materia de Negocios Electrónicos I.
              Es responsable del tratamiento de los datos personales
              recolectados a través de este sitio.
            </p>

            <h2>2. Datos que recolectamos</h2>
            <p>
              Para operar el punto de venta y atender solicitudes de contacto
              recopilamos datos de identificación y contacto: nombre, correo
              electrónico, teléfono y datos del establecimiento.
            </p>

            <h2>3. Finalidad</h2>
            <p>
              Los datos se usan para dar acceso al sistema, atender soporte o
              demostraciones y mejorar la experiencia de uso. No se venden ni se
              comparten con terceros ajenos a la operación del servicio.
            </p>

            <h2>4. Contacto</h2>
            <p>
              Para dudas sobre este aviso o para solicitar la actualización o
              eliminación de tus datos, escribe a{" "}
              <a href="mailto:servi.tootal@gmail.com">
                servi.tootal@gmail.com
              </a>
              .
            </p>
          </article>

          <figure className="photo-band photo-band--small">
            <img
              src="/images/restaurant-tables.webp"
              alt="Mesas preparadas en un restaurante"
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
