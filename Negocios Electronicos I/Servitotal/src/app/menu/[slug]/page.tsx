"use client";

import Link from "next/link";
import { useEffect, useState, use } from "react";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { Icon } from "@/components/ui/Icon";
import { formatCurrency } from "@/lib/store";

interface MenuItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  category: string;
  available: boolean;
  image?: string;
}

interface RestaurantInfo {
  name: string;
  phone?: string;
  address?: string;
}

const DEMO_RESTAURANT: RestaurantInfo = {
  name: "Café Servitotal",
  address: "Centro, Puebla",
};

const DEMO_MENU: MenuItem[] = [
  {
    id: "demo-tacos",
    name: "Tacos de arrachera",
    description: "Tres tacos con cebolla, cilantro y limón.",
    price: 95,
    category: "Alimentos",
    available: true,
    image: "/images/menu-tacos.webp",
  },
  {
    id: "demo-coffee",
    name: "Café de la casa",
    description: "Espresso doble con leche al vapor.",
    price: 48,
    category: "Bebidas",
    available: true,
    image: "/images/menu-coffee.webp",
  },
  {
    id: "demo-dessert",
    name: "Postre de cajeta",
    description: "Helado de vainilla con cajeta y galleta.",
    price: 65,
    category: "Postres",
    available: true,
    image: "/images/menu-dessert.webp",
  },
  {
    id: "demo-enchiladas",
    name: "Enchiladas verdes",
    description: "Tortillas rellenas de pollo, salsa verde y crema.",
    price: 110,
    category: "Alimentos",
    available: true,
  },
  {
    id: "demo-horchata",
    name: "Agua de horchata",
    description: "Vaso de 12 oz, preparada en casa.",
    price: 35,
    category: "Bebidas",
    available: true,
  },
];

export default function PublicMenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;

  const [loading, setLoading] = useState(true);
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState("Todos");
  const [isDemo, setIsDemo] = useState(false);

  useEffect(() => {
    async function fetchPublicMenu() {
      try {
        if (slug === "demo") {
          setRestaurant(DEMO_RESTAURANT);
          setMenuItems(DEMO_MENU);
          setIsDemo(true);
          setLoading(false);
          return;
        }

        let restData: RestaurantInfo | null = null;
        let rawItems: any[] = [];

        const restSnap = await getDoc(doc(db, "restaurants", slug));

        if (restSnap.exists()) {
          const r = restSnap.data();
          restData = {
            name: r.name || r.restaurantName,
            phone: r.phone,
            address: r.address,
          };
        }

        if (restData) {
          setRestaurant(restData);

          const menuSnap = await getDocs(
            collection(db, "restaurants", slug, "menu")
          );
          rawItems = menuSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

          const items: MenuItem[] = rawItems.map((item: any, index: number) => ({
            id: String(item.id || index),
            name: item.name || item.nombre || "Platillo",
            description: item.description || item.descripcion || "",
            price: Number(item.price || item.precio || 0),
            category: item.category || item.categoria || "Alimentos",
            available:
              item.available !== undefined
                ? item.available
                : item.disponible !== undefined
                ? item.disponible
                : true,
            image: item.image || item.imagen || item.imageUrl || "",
          }));

          setMenuItems(items);
        }
      } catch (err) {
        console.error("Error al cargar menú público:", err);
      } finally {
        setLoading(false);
      }
    }

    if (slug) fetchPublicMenu();
  }, [slug]);

  if (loading) {
    return (
      <div className="public-menu-page">
        <LoadingState label="Cargando menú..." />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="public-menu-page">
        <EmptyState
          title="Menú no disponible"
          description="El enlace no existe o el restaurante aún no publicó su carta."
        />
      </div>
    );
  }

  const availableItems = menuItems.filter((item) => item.available !== false);
  const categories = [
    "Todos",
    ...Array.from(new Set(availableItems.map((item) => item.category))),
  ];
  const filteredItems =
    activeCategory === "Todos"
      ? availableItems
      : availableItems.filter((item) => item.category === activeCategory);

  return (
    <div className="public-menu-page">
      <figure className="public-menu-cover">
        <img
          src="/images/dining-room.webp"
          alt="Platillo servido en una mesa de restaurante"
          width={1200}
          height={800}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          data-source="stand-in"
          data-subject="restaurant service"
        />
      </figure>

      <header className="public-menu-header">
        {isDemo && (
          <span className="badge badge--neutral public-menu-demo-badge">
            Menú de ejemplo
          </span>
        )}
        <h1 className="public-menu-header__title">{restaurant.name}</h1>
        {restaurant.address && (
          <p className="public-menu-header__meta">
            <Icon name="map-pin" size={15} />
            {restaurant.address}
          </p>
        )}
        {restaurant.phone && (
          <p className="public-menu-header__meta">
            <Icon name="mobile" size={15} />
            {restaurant.phone}
          </p>
        )}
      </header>

      {availableItems.length > 0 && (
        <div className="public-menu-tabs" role="group" aria-label="Categorías del menú">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              className={`public-menu-tab ${
                activeCategory === category ? "public-menu-tab--active" : ""
              }`}
              onClick={() => setActiveCategory(category)}
              aria-pressed={activeCategory === category}
            >
              {category}
            </button>
          ))}
        </div>
      )}

      {availableItems.length > 0 && (
        <p className="public-menu-count" role="status" aria-live="polite">
          {filteredItems.length} platillos · {activeCategory}
        </p>
      )}

      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<Icon name="menu" size={28} />}
          title={availableItems.length === 0 ? "Menú vacío" : "Sin platillos en esta categoría"}
          description={
            availableItems.length === 0
              ? "El restaurante aún no publicó platillos disponibles."
              : "Prueba con otra categoría."
          }
        />
      ) : (
        <ul className="public-menu-list">
          {filteredItems.map((item) => (
            <li key={item.id} className="public-menu-item">
              {item.image ? (
                <img
                  className="public-menu-item__image"
                  src={item.image}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  width={72}
                  height={72}
                  data-source={isDemo ? "stand-in" : "client"}
                  data-subject={item.name}
                />
              ) : (
                <div className="public-menu-item__placeholder" aria-hidden="true">
                  <Icon name="menu" size={22} />
                </div>
              )}

              <div className="public-menu-item__body">
                <div className="public-menu-item__heading">
                  <h2 className="public-menu-item__name">{item.name}</h2>
                  <span className="public-menu-item__price">
                    {formatCurrency(item.price)}
                  </span>
                </div>
                {item.description && (
                  <p className="public-menu-item__description">{item.description}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <footer className="public-menu-footer">
        Menú digital de{" "}
        <Link href="/">
          <strong>Servitotal</strong>
        </Link>
      </footer>
    </div>
  );
}
