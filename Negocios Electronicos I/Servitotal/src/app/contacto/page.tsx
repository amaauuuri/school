"use client";

import { FormEvent, useState } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";

const ITP_MAP_EMBED =
  "https://maps.google.com/maps?q=Instituto+Tecnol%C3%B3gico+de+Puebla,+Av.+Tecnol%C3%B3gico+725,+Puebla&hl=es&z=16&output=embed";

const CONTACT_EMAIL = "servi.tootal@gmail.com";

const CONTACT_SLIDES = [
  {
    src: "/images/dining-room.webp",
    alt: "Platillo servido en una mesa durante el servicio",
  },
  {
    src: "/images/restaurant-detail.webp",
    alt: "Terraza de restaurante con mesas preparadas",
  },
  {
    src: "/images/restaurant-tables.webp",
    alt: "Mesas preparadas en un restaurante",
  },
];

export default function ContactoPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [activeSlide, setActiveSlide] = useState(0);

  function moveSlide(direction: number) {
    setActiveSlide(
      (current) =>
        (current + direction + CONTACT_SLIDES.length) % CONTACT_SLIDES.length
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    const subject = `Contacto Servitotal · ${restaurantName || name}`;
    const body = [
      `Nombre: ${name}`,
      `Correo: ${email}`,
      phone ? `Teléfono: ${phone}` : null,
      restaurantName ? `Restaurante: ${restaurantName}` : null,
      "",
      message,
    ]
      .filter(Boolean)
      .join("\n");

    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    setStatus("Se abrió tu cliente de correo con el mensaje listo para enviar.");
  }

  return (
    <PublicLayout>
      <PageHeader
        eyebrow="Contacto"
        title="Hablemos de tu restaurante"
        description="Dudas, soporte o una demostración del sistema. Respondemos por correo."
      />

      <section className="section section--muted">
        <div className="container">
          <div className="contact-grid">
            <div className="contact-card" id="contacto-form">
              <h2 className="contact-card__title">Envíanos un mensaje</h2>
              <form onSubmit={handleSubmit}>
                <div className="form-stack">
                  <div className="form-group">
                    <label className="form-label" htmlFor="contactName">
                      Nombre
                    </label>
                    <input
                      id="contactName"
                      type="text"
                      className="form-input"
                      placeholder="Ana Martínez"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-row form-row--2">
                    <div className="form-group">
                      <label className="form-label" htmlFor="contactEmail">
                        Correo
                      </label>
                      <input
                        id="contactEmail"
                        type="email"
                        className="form-input"
                        placeholder="ana@restaurante.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="contactPhone">
                        Teléfono
                      </label>
                      <input
                        id="contactPhone"
                        type="tel"
                        className="form-input"
                        placeholder="5512345678"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="contactRestaurant">
                      Restaurante (opcional)
                    </label>
                    <input
                      id="contactRestaurant"
                      type="text"
                      className="form-input"
                      placeholder="Café Central"
                      value={restaurantName}
                      onChange={(e) => setRestaurantName(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="contactMessage">
                      Mensaje
                    </label>
                    <textarea
                      id="contactMessage"
                      className="form-textarea"
                      placeholder="Cuéntanos qué necesitas..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      required
                    />
                  </div>

                  <Button type="submit" variant="primary" block>
                    Preparar correo
                  </Button>

                  <p className="form-hint" role="status" aria-live="polite">
                    {status ||
                      "Este formulario abre tu cliente de correo; no guarda datos en el sitio."}
                  </p>
                </div>
              </form>
            </div>

            <div className="contact-aside">
              <div className="contact-method">
                <div className="contact-method__icon" aria-hidden="true">
                  <Icon name="mail" size={20} />
                </div>
                <div>
                  <h3 className="contact-method__title">Correo</h3>
                  <a href={`mailto:${CONTACT_EMAIL}`} className="contact-method__link">
                    {CONTACT_EMAIL}
                  </a>
                </div>
              </div>

              <div
                className="contact-carousel"
                aria-roledescription="carrusel"
                aria-label="Imágenes de restaurantes"
              >
                <div className="contact-carousel__media">
                  {CONTACT_SLIDES.map((slide, index) => (
                    <img
                      key={slide.src}
                      src={slide.src}
                      alt={slide.alt}
                      width={1200}
                      height={800}
                      loading={index === 0 ? "eager" : "lazy"}
                      decoding="async"
                      className={index === activeSlide ? "is-active" : ""}
                      data-source="stand-in"
                      data-subject="restaurant operation"
                    />
                  ))}
                </div>

                <div className="contact-carousel__controls">
                  <button
                    type="button"
                    onClick={() => moveSlide(-1)}
                    aria-label="Imagen anterior"
                  >
                    <Icon name="arrow-left" size={18} />
                  </button>

                  <div className="contact-carousel__dots">
                    {CONTACT_SLIDES.map((slide, index) => (
                      <button
                        key={slide.src}
                        type="button"
                        className={`contact-carousel__dot ${
                          index === activeSlide
                            ? "contact-carousel__dot--active"
                            : ""
                        }`}
                        onClick={() => setActiveSlide(index)}
                        aria-label={`Ver imagen ${index + 1}`}
                        aria-pressed={index === activeSlide}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => moveSlide(1)}
                    aria-label="Imagen siguiente"
                  >
                    <Icon name="arrow-right" size={18} />
                  </button>
                </div>

                <div className="contact-carousel__cta">
                  <p>
                    ¿Quieres verlo con la operación de tu restaurante? Te
                    mostramos el flujo completo.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      document
                        .getElementById("contacto-form")
                        ?.scrollIntoView({ behavior: "smooth", block: "center" })
                    }
                  >
                    Escríbenos
                  </Button>
                </div>
              </div>

              <div className="card contact-map">
                <div className="contact-map__header">
                  <h3 className="contact-map__title">Instituto Tecnológico de Puebla</h3>
                  <p className="text-sm text-muted">Sede del proyecto</p>
                </div>
                <iframe
                  className="map-embed"
                  src={ITP_MAP_EMBED}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title="Ubicación del ITP en Google Maps"
                />
                <a
                  href="https://maps.app.goo.gl/4L9Ptu3j7zqTrnVTA"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="contact-map__link"
                >
                  Abrir en Google Maps
                  <Icon name="external" size={15} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
