"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/lib/AuthContext";
import { flushOutbox } from "@/lib/integrations/outboxClient";

interface OutboxCounts {
  pending: number;
  retry: number;
  processing: number;
  dead: number;
  done: number;
}

interface HealthResponse {
  ok: boolean;
  enabled: boolean;
  configured: boolean;
  missing: string[];
  apiUrl: string | null;
  branchId: string;
  firebaseAdmin: boolean;
  outbox: OutboxCounts | null;
  erp: { ok: boolean; data?: unknown; error?: string };
  timestamp: string;
}

interface AureusIntegrationCardProps {
  restaurantId: string | null;
}

export function AureusIntegrationCard({
  restaurantId,
}: AureusIntegrationCardProps) {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [message, setMessage] = useState("");

  const loadHealth = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch(
        `/api/integrations/aureus/health?restaurantId=${encodeURIComponent(
          restaurantId
        )}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        }
      );
      const data = (await res.json().catch(() => null)) as HealthResponse | null;
      setHealth(data);
    } catch (err) {
      console.error("[aureus-ui] Error consultando salud:", err);
    } finally {
      setLoading(false);
    }
  }, [restaurantId, user]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  async function handleFlush(retryDead = false) {
    if (!restaurantId) return;
    setFlushing(true);
    setMessage("");
    try {
      const result = await flushOutbox(restaurantId, undefined, retryDead);
      if (!result.ok) {
        setMessage(result.error ?? "No se pudo procesar la cola.");
      } else {
        const summary = result.summary;
        setMessage(
          summary
            ? `Procesados ${summary.processed}: ${summary.succeeded} ok, ${summary.retried} reintento, ${summary.dead} muertos.`
            : "Cola procesada."
        );
      }
      await loadHealth();
    } finally {
      setFlushing(false);
    }
  }

  const outbox = health?.outbox;
  const erpOk = health?.erp?.ok;

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "1rem",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h3 style={{ fontWeight: 600, marginBottom: "0.25rem" }}>
            Integración AureusERP
          </h3>
          <p className="text-sm text-muted" style={{ margin: 0 }}>
            Ventas, facturas, empleados e inventario se sincronizan por cola con
            reintentos automáticos.
          </p>
        </div>
        <span
          className="badge badge--neutral"
          style={{ textTransform: "none", whiteSpace: "nowrap" }}
        >
          {health
            ? erpOk
              ? "Conectado"
              : health.configured
              ? "ERP sin respuesta"
              : "Sin configurar"
            : loading
            ? "Consultando..."
            : "—"}
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: "0.75rem",
          marginTop: "1.25rem",
        }}
      >
        <Metric label="Pendientes" value={outbox?.pending ?? "—"} />
        <Metric label="Reintentos" value={outbox?.retry ?? "—"} />
        <Metric label="Muertos (DLQ)" value={outbox?.dead ?? "—"} />
        <Metric label="Procesados" value={outbox?.done ?? "—"} />
      </div>

      <div
        className="text-sm text-muted"
        style={{ marginTop: "1rem", lineHeight: 1.7, wordBreak: "break-word" }}
      >
        <div>
          <strong>API:</strong> {health?.apiUrl || "No configurada"} ·{" "}
          <strong>Sucursal:</strong> {health?.branchId || "main"}
        </div>
        <div>
          <strong>Firebase Admin:</strong>{" "}
          {health?.firebaseAdmin ? "Configurado" : "Falta cuenta de servicio"}
        </div>
        {health?.missing && health.missing.length > 0 && (
          <div>
            <strong>Faltan:</strong> {health.missing.join(", ")}
          </div>
        )}
        {health?.erp && !health.erp.ok && health.erp.error && (
          <div style={{ color: "var(--color-danger)" }}>{health.erp.error}</div>
        )}
      </div>

      {message && (
        <p className="text-sm" style={{ marginTop: "0.75rem" }} role="status">
          {message}
        </p>
      )}

      <div style={{ display: "flex", gap: "0.5rem", marginTop: "1.25rem" }}>
        <Button variant="outline" onClick={loadHealth} disabled={loading}>
          {loading ? "Consultando..." : "Probar conexión"}
        </Button>
        <Button
          onClick={() => handleFlush()}
          disabled={flushing || !restaurantId}
        >
          {flushing ? (
            "Procesando..."
          ) : (
            <span className="inline-status">
              <Icon name="sync" size={15} />
              Procesar cola ahora
            </span>
          )}
        </Button>
        {(outbox?.dead ?? 0) > 0 && (
          <Button
            variant="outline"
            onClick={() => handleFlush(true)}
            disabled={flushing || !restaurantId}
          >
            Reintentar fallidos ({outbox?.dead})
          </Button>
        )}
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <div
      style={{
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-sm)",
        padding: "0.65rem 0.75rem",
        background: "var(--color-bg)",
      }}
    >
      <div className="text-sm text-muted">{label}</div>
      <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>{value}</div>
    </div>
  );
}
