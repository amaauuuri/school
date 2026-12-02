"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/LoadingState";
import { useAuth } from "@/lib/AuthContext";
import { useFirestore } from "@/lib/FirestoreContext";
import {
  clockInShift,
  clockOutShift,
  subscribeTodayShift,
} from "@/lib/staffShifts";
import type { StaffShift } from "@/lib/types";

function formatTime(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AttendanceView() {
  const { user, profile } = useAuth();
  const { restaurantConfig } = useFirestore();
  const [shift, setShift] = useState<StaffShift | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const restaurantId = useMemo(() => {
    if (!profile) return null;
    return profile.role === "ADMIN"
      ? user?.uid ?? null
      : profile.restaurantId ?? null;
  }, [profile, user]);

  useEffect(() => {
    if (!user) return;
    return subscribeTodayShift(user.uid, setShift);
  }, [user]);

  useEffect(() => {
    if (shift?.status !== "open") return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [shift?.status]);

  const liveHours = useMemo(() => {
    if (!shift) return 0;
    if (shift.status === "closed") return shift.hours ?? 0;
    const start = new Date(shift.startedAt).getTime();
    if (!Number.isFinite(start)) return 0;
    return Math.max(0, Math.round(((now - start) / 3_600_000) * 100) / 100);
  }, [shift, now]);

  async function handleClockIn() {
    if (!user || !restaurantId) return;
    setWorking(true);
    setError("");
    try {
      await clockInShift({
        restaurantId,
        staffUid: user.uid,
        staffName: profile?.name ?? user.email ?? "Empleado",
        branchId: restaurantConfig?.branchId ?? profile?.branchId ?? "main",
        position: profile?.position,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo registrar la entrada."
      );
    } finally {
      setWorking(false);
    }
  }

  async function handleClockOut() {
    if (!user || !restaurantId) return;
    setWorking(true);
    setError("");
    try {
      await clockOutShift({
        restaurantId,
        staffUid: user.uid,
        staffName: profile?.name ?? user.email ?? "Empleado",
        branchId: restaurantConfig?.branchId ?? profile?.branchId ?? "main",
        position: profile?.position,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo registrar la salida."
      );
    } finally {
      setWorking(false);
    }
  }

  if (!profile || !user) {
    return <LoadingState label="Cargando asistencia..." />;
  }

  return (
    <div className="card" style={{ maxWidth: "640px" }}>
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
          <h2 style={{ fontWeight: 600, marginBottom: "0.25rem" }}>
            Turno de {profile.name}
          </h2>
          <p className="text-sm text-muted" style={{ margin: 0 }}>
            La entrada, salida y horas trabajadas se sincronizan con
            AureusERP automáticamente.
          </p>
        </div>
        <span
          className="badge badge--neutral"
          style={{ textTransform: "none" }}
        >
          {shift?.status === "open"
            ? "Turno abierto"
            : shift?.status === "closed"
            ? "Turno cerrado"
            : "Sin turno"}
        </span>
      </div>

      {error && (
        <div className="inline-alert inline-alert--error" role="alert">
          {error}
        </div>
      )}

      {shift ? (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: "0.75rem",
              marginTop: "1.25rem",
            }}
          >
            <Metric label="Entrada" value={formatTime(shift.startedAt)} />
            <Metric label="Salida" value={formatTime(shift.endedAt)} />
            <Metric
              label="Horas"
              value={liveHours.toFixed(2)}
            />
            <Metric
              label="Sucursal"
              value={shift.branchId || "main"}
            />
          </div>

          <div style={{ display: "flex", gap: "0.5rem", marginTop: "1.25rem" }}>
            {shift.status === "open" ? (
              <Button
                variant="primary"
                onClick={handleClockOut}
                disabled={working}
              >
                {working ? (
                  "Registrando..."
                ) : (
                  <span className="inline-status">
                    <Icon name="check" size={15} />
                    Registrar salida
                  </span>
                )}
              </Button>
            ) : (
              <span className="text-sm text-muted">
                Turno cerrado. Las horas se enviaron a AureusERP.
              </span>
            )}
          </div>
        </>
      ) : (
        <>
          <div style={{ marginTop: "1rem" }}>
            <EmptyState
              icon={<Icon name="clock" size={26} />}
              title="Aún no registras entrada"
              description="Registra tu entrada al iniciar el turno. La salida se registra al terminar."
            />
          </div>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
            <Button
              variant="primary"
              onClick={handleClockIn}
              disabled={working || !restaurantId}
            >
              {working ? "Registrando..." : "Registrar entrada"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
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
      <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{value}</div>
    </div>
  );
}
