"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/Button";
import { GoogleButton } from "@/components/ui/GoogleButton";
import { useAuth } from "@/lib/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { user, profile, signInWithPhoneOrEmail, signInWithGoogle } = useAuth();
  
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // 🟢 CORRECCIÓN: No forzar /admin/menu inmediatamente sin validar suscripción y correo.
  useEffect(() => {
    if (user && profile) {
      if (profile.role === "ADMIN") {
        // AuthGuard en /admin verifica correo y suscripción antes de mostrar el panel.
        router.push("/admin/menu");
      } else {
        router.push("/dashboard/mesas");
      }
    }
  }, [user, profile, router]);
  
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signInWithPhoneOrEmail(identifier, password);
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
      setError(err.message || "No se pudo iniciar sesión con Google.");
      setLoading(false);
    }
  }

  return (
    <PublicLayout>
      <div className="auth-page auth-page--split">
        <div className="auth-visual">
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

        <div className="auth-card">
          <h1 className="auth-card__title">Iniciar sesión</h1>
          <p className="auth-card__subtitle">
            Accede al panel de tu restaurante Servitotal.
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
                <label className="form-label" htmlFor="identifier">
                  Correo electrónico o Teléfono celular
                </label>
                <input
                  id="identifier"
                  type="text"
                  className="form-input"
                  placeholder="ejemplo@restaurante.com o 5512345678"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="password">
                  Contraseña
                </label>
                <input
                  id="password"
                  type="password"
                  className="form-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <Button type="submit" variant="primary" block disabled={loading}>
                {loading ? "Iniciando sesión..." : "Entrar al panel"}
              </Button>
            </div>
          </form>

          <div className="auth-card__divider">o</div>

          <GoogleButton onClick={handleGoogleSignIn} disabled={loading} />

          <p className="text-sm text-muted" style={{ textAlign: "center", marginTop: "1.5rem" }}>
            ¿No tienes cuenta?{" "}
            <Link href="/registro" className="text-link">
              Crear cuenta
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}