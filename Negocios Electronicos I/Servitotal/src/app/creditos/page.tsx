import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHeader } from "@/components/ui/PageHeader";

const PHOTOS = [
  {
    name: "dining-room.webp",
    description: "Platillo servido en una mesa",
    url: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0",
  },
  {
    name: "restaurant-tables.webp",
    description: "Mesas preparadas en un restaurante",
    url: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4",
  },
  {
    name: "restaurant-detail.webp",
    description: "Terraza de restaurante",
    url: "https://images.unsplash.com/photo-1559339352-11d035aa65de",
  },
  {
    name: "project-desk.webp",
    description: "Escritorio de trabajo del proyecto",
    url: "https://images.unsplash.com/photo-1499951360447-b19be8fe80f5",
  },
  {
    name: "menu-tacos.webp",
    description: "Tacos servidos en un plato",
    url: "https://images.unsplash.com/photo-1551504734-5ee1c4a1479b",
  },
  {
    name: "menu-coffee.webp",
    description: "Cafés servidos en una mesa",
    url: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085",
  },
  {
    name: "menu-dessert.webp",
    description: "Postre con cajeta",
    url: "https://images.unsplash.com/photo-1551024506-0bccd828d307",
  },
];

export default function CreditosPage() {
  return (
    <PublicLayout>
      <PageHeader
        eyebrow="Créditos"
        title="Fotografías del sitio"
        description="Imágenes de referencia utilizadas en este proyecto académico."
        align="left"
      />

      <section className="section">
        <div className="container container--narrow">
          <article className="legal-card">
            <p>
              Las fotografías de este sitio provienen de{" "}
              <a
                href="https://unsplash.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                Unsplash
              </a>{" "}
              y se usan como material de referencia para el proyecto. No
              representan necesariamente al restaurante que opera el sistema.
            </p>

            <ul className="credits-list">
              {PHOTOS.map((photo) => (
                <li key={photo.name}>
                  <strong>{photo.description}</strong>
                  <a
                    href={photo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {photo.name}
                  </a>
                </li>
              ))}
            </ul>

            <p>
              Licencia de Unsplash:{" "}
              <a
                href="https://unsplash.com/license"
                target="_blank"
                rel="noopener noreferrer"
              >
                unsplash.com/license
              </a>
              .
            </p>
          </article>
        </div>
      </section>
    </PublicLayout>
  );
}
