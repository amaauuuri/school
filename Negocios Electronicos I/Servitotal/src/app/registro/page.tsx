"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState, Suspense } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/Button";
import { GoogleButton } from "@/components/ui/GoogleButton";
import { useAuth } from "@/lib/AuthContext";

function RegistroPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planParam = searchParams.get("plan");

  const { user, profile, signUpAdmin, signInWithGoogle } = useAuth();

  const [name, setName] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkoutTriggered, setCheckoutTriggered] = useState(false);

  useEffect(() => {
    // 🟢 Solo procedemos si hay usuario, perfil Y EL CORREO YA FUE VERIFICADO
    if (user && profile && user.emailVerified && !checkoutTriggered) {
      setCheckoutTriggered(true);

      // Si traía un plan en la URL (?plan=...), lo mandamos directo al Checkout
      if (planParam) {
        setLoading(true);
        fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId: planParam,
            userId: user.uid,
            userEmail: user.email,
          }),
        })
          .then((res) => res.json())
          .then((data) => {
            if (data.url) {
              window.location.href = data.url;
            } else {
              setError(data.error || "Error al iniciar Stripe Checkout.");
              setLoading(false);
            }
          })
          .catch((err) => {
            console.error(err);
            setError("Error de red al conectar con Stripe.");
            setLoading(false);
          });
      } else {
        router.push("/servicios");
        
      }
      
    }
    
  }
  , [user, profile, planParam, checkoutTriggered, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signUpAdmin(name, restaurantName, email, password, phone);
      // Tras registrarse, no hacemos router.push aquí.
      // AuthGuard interceptará la pantalla solicitando la verificación de correo.
    } catch (err: any) {
      setError(err.message || "Algo salió mal. Por favor, inténtalo de nuevo.");
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError("");
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setError(err.message || "No se pudo completar el registro con Google.");
      setLoading(false);
    }
  }

  return (
    <div className="auth-page auth-page--split">
      <div className="auth-visual">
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
      </div>

      <div className="auth-card">
        <h1 className="auth-card__title">Crea tu cuenta</h1>
        <p className="auth-card__subtitle">
          Registra tu restaurante y empieza a operar en minutos.
        </p>

        {error && (
          <div
            style={{
              background: "var(--color-danger-light)",
              color: "var(--color-danger)",
              padding: "0.75rem",
              borderRadius: "var(--radius-sm)",
              fontSize: "0.875rem",
              marginBottom: "1rem",
              border: "1px solid rgba(220, 38, 38, 0.2)",
              fontWeight: 500,
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div className="form-group">
              <label className="form-label" htmlFor="name">
                Tu nombre
              </label>
              <input
                id="name"
                type="text"
                className="form-input"
                placeholder="María González"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="restaurant">
                Nombre del restaurante
              </label>
              <input
                id="restaurant"
                type="text"
                className="form-input"
                placeholder="La Cocina de María"
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="form-row form-row--2">
              <div className="form-group">
                <label className="form-label" htmlFor="phone">
                  Teléfono celular
                </label>
                <input
                  id="phone"
                  type="tel"
                  className="form-input"
                  placeholder="5512345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="email">
                  Correo electrónico
                </label>
                <input
                  id="email"
                  type="email"
                  className="form-input"
                  placeholder="contacto@restaurante.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                className="form-input"
                placeholder="Mínimo 8 caracteres"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <Button type="submit" variant="primary" block disabled={loading}>
              {loading ? "Procesando registro..." : "Crear cuenta"}
            </Button>
          </div>
        </form>

        <div className="auth-card__divider">o</div>

        <GoogleButton onClick={handleGoogleSignIn} disabled={loading} />

        <p className="text-sm text-muted" style={{ textAlign: "center", marginTop: "1.5rem" }}>
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="text-link">
            Inicia sesión
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegistroPage() {
  return (
    <PublicLayout>
      <Suspense fallback={
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "60vh" }}>
          <div className="text-muted">Cargando formulario...</div>
        </div>
      }>
        <RegistroPageContent />
      </Suspense>
    </PublicLayout>
  );
}