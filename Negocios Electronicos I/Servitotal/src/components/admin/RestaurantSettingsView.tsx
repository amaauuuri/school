"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/ui/LoadingState";
import { Icon } from "@/components/ui/Icon";
import { useFirestore } from "@/lib/FirestoreContext";
import { useAuth, UserProfile } from "@/lib/AuthContext";
import { getPlanByKey, getPlanTableLimit } from "@/lib/plans";
import { collection, query, where, getDocs, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { QRCodeSVG } from "qrcode.react";
import { AureusIntegrationCard } from "./AureusIntegrationCard";
import {
  deactivateEmployeeInErp,
  syncEmployeesBatch,
} from "@/lib/integrations/employeeSync";
import type { EmployeePosition } from "@/lib/integrations/aureus/types";

interface StaffMember extends UserProfile {}

export function RestaurantSettingsView() {
  const { restaurantConfig, updateRestaurantConfig, loadingData } = useFirestore();
  const { profile, createStaffAccount, user } = useAuth();

  const planId = (restaurantConfig as any)?.planId;
  const currentPlan = getPlanByKey(planId);
  const maxAllowedTables = getPlanTableLimit(planId);

  // URL del Menú Digital Público (Usa el slug del restaurante o su UID como fallback)
  const menuSlug = (restaurantConfig as any)?.slug || profile?.uid || "demo";
  const publicMenuUrl = `https://servitotal.expando.mx/menu/${menuSlug}`;

  // Config form
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingReport, setSendingReport] = useState(false);
  const [reportStatus, setReportStatus] = useState("");
  const [form, setForm] = useState({
    name: "",
    address: "",
    phone: "",
    email: "",
    tableCount: 8,
    taxRate: 0.16,
  });

  // Keep form in sync with live restaurantConfig
  useEffect(() => {
    if (restaurantConfig) {
      const maxTables = getPlanTableLimit((restaurantConfig as any)?.planId);
      setForm({
        name: restaurantConfig.name || "",
        address: restaurantConfig.address || "",
        phone: restaurantConfig.phone || "",
        email: restaurantConfig.email || "",
        tableCount: Math.min(maxTables, restaurantConfig.tableCount || 8),
        taxRate: 0.16,
      });
    }
  }, [restaurantConfig]);

  async function handleSendMonthlyReport() {
    if (!form.email && !restaurantConfig?.email) {
      setReportStatus("Primero ingresa un correo de contacto arriba.");
      return;
    }
  
    setSendingReport(true);
    setReportStatus("");
  
    try {
      const now = new Date();
      const firstDayMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      
      const q = query(
        collection(db, "sales_history"),
        where("restaurantId", "==", profile?.uid),
        where("closedAt", ">=", firstDayMonth)
      );
      const snap = await getDocs(q);
  
      let totalSales = 0;
      let totalTips = 0;
      let totalOrders = snap.docs.length;
      const dishCountMap: Record<string, number> = {};
  
      snap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const subtotal = Number(data.subtotal ?? data.totalAmount ?? 0);
        const tax = Number(data.tax ?? 0);
        totalSales += subtotal + tax;
        totalTips += Number(data.tip ?? 0);
  
        if (Array.isArray(data.items)) {
          data.items.forEach((item: any) => {
            dishCountMap[item.nombre] = (dishCountMap[item.nombre] || 0) + item.cantidad;
          });
        }
      });
  
      const topDishes = Object.entries(dishCountMap)
        .map(([name, qty]) => ({ name, qty }))
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 3);
  
      const monthName = now.toLocaleString("es-MX", { month: "long", year: "numeric" });
      const token = await user?.getIdToken();
      if (!token) {
        throw new Error("Sesión no válida.");
      }
  
      const res = await fetch("/api/send-monthly-report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          restaurantName: form.name || "Tu Restaurante",
          monthName: monthName.charAt(0).toUpperCase() + monthName.slice(1),
          totalSales,
          totalOrders,
          totalTips,
          topDishes,
        }),
      });
  
      if (!res.ok) throw new Error("Error al procesar el correo.");
  
      setReportStatus("Reporte enviado con éxito a tu correo.");
      setTimeout(() => setReportStatus(""), 4000);
    } catch (err: any) {
      setReportStatus("Hubo un error al enviar el reporte.");
      console.error(err);
    } finally {
      setSendingReport(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateRestaurantConfig({
        ...form,
        tableCount: Math.min(maxAllowedTables, Math.max(1, form.tableCount)),
        taxRate: 0.16,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  // Staff management
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffPosition, setStaffPosition] =
    useState<EmployeePosition>("waiter");
  const [staffError, setStaffError] = useState("");
  const [staffSuccess, setStaffSuccess] = useState("");
  const [submittingStaff, setSubmittingStaff] = useState(false);
  const [syncingStaff, setSyncingStaff] = useState(false);
  const [staffSyncMessage, setStaffSyncMessage] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const fetchStaff = async () => {
    if (!profile?.uid) return;
    setLoadingStaff(true);
    try {
      const q = query(
        collection(db, "users"),
        where("restaurantId", "==", profile.uid)
      );
      const snap = await getDocs(q);
      setStaffMembers(
        snap.docs
          .map((d) => d.data() as StaffMember)
          .filter((member) => member.role === "STAFF")
      );
    } finally {
      setLoadingStaff(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, [profile]);

  async function handleAddStaff(e: FormEvent) {
    e.preventDefault();
    setStaffError("");
    setStaffSuccess("");
    setSubmittingStaff(true);
    try {
      await createStaffAccount(
        staffName,
        staffEmail,
        staffPassword,
        staffPosition
      );
      setStaffSuccess(
        "¡Personal registrado! Se envió un correo de verificación y el alta quedó en la cola de AureusERP."
      );
      setStaffName("");
      setStaffEmail("");
      setStaffPassword("");
      setStaffPosition("waiter");
      await fetchStaff();
      setTimeout(() => {
        setShowAddForm(false);
        setStaffSuccess("");
      }, 3000);
    } catch (err: any) {
      setStaffError(err.message ?? "Error al crear la cuenta del personal.");
    } finally {
      setSubmittingStaff(false);
    }
  }

  async function handleSyncStaff() {
    if (!profile?.uid) return;
    setSyncingStaff(true);
    setStaffSyncMessage("");
    try {
      const employees = new Map<
        string,
        {
          uid: string;
          name: string;
          email: string;
          phone?: string;
          position: "waiter" | "cook" | "cashier" | "admin" | "other";
          branchId: string;
          status: "ACTIVE" | "INACTIVE";
        }
      >();

      employees.set(profile.uid, {
        uid: profile.uid,
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        position: "admin",
        branchId: profile.branchId ?? "main",
        status: profile.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
      });

      for (const member of staffMembers) {
        employees.set(member.uid, {
          uid: member.uid,
          name: member.name,
          email: member.email,
          phone: member.phone,
          position: member.position ?? "waiter",
          branchId: member.branchId ?? "main",
          status: member.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
        });
      }

      const result = await syncEmployeesBatch(
        profile.uid,
        Array.from(employees.values())
      );

      setStaffSyncMessage(
        result.warning ??
          `Personal en cola: ${result.queued}. Procesados: ${result.processed}. Fallidos: ${result.failed}.`
      );
    } catch (err) {
      setStaffSyncMessage(
        err instanceof Error
          ? err.message
          : "No se pudo sincronizar el personal."
      );
    } finally {
      setSyncingStaff(false);
    }
  }

  async function handleRevokeStaff(uid: string, name: string) {
    if (!confirm(`¿Estás seguro de que deseas revocar el acceso a ${name}? Ya no podrá ingresar al sistema.`)) {
      return;
    }

    setRevokingId(uid);
    try {
      const userRef = doc(db, "users", uid);
      await updateDoc(userRef, {
        status: "INACTIVE",
        restaurantName: "",
      });

      const member = staffMembers.find((entry) => entry.uid === uid);
      if (member && profile?.uid) {
        void deactivateEmployeeInErp(profile.uid, {
          uid: member.uid,
          name: member.name,
          email: member.email,
          phone: member.phone,
          position: member.position ?? "waiter",
          branchId: member.branchId ?? "main",
          status: "INACTIVE",
        }).catch((err) => {
          console.error("[aureus-employees] No se pudo desactivar:", err);
        });
      }

      await fetchStaff();
    } catch (err) {
      console.error("Error al revocar acceso:", err);
      alert("Hubo un error al revocar el acceso.");
    } finally {
      setRevokingId(null);
    }
  }

  if (loadingData) {
    return <LoadingState label="Cargando configuración..." />;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      {/* Config Form */}
      <form onSubmit={handleSubmit}>
        <div className="grid grid--2">
          {/* Tarjeta 1: Datos del Negocio */}
          <div className="card">
            <h3 style={{ fontWeight: 600, marginBottom: "1.25rem" }}>Datos del negocio</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div className="form-group">
                <label className="form-label" htmlFor="settings-name">Nombre del restaurante</label>
                <input
                  id="settings-name"
                  className="form-input"
                  placeholder="ej. La Cocina de María"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="settings-address">Dirección</label>
                <input
                  id="settings-address"
                  className="form-input"
                  placeholder="Ingresa la dirección física del restaurante (ej. Av. Reforma #123, Col. Centro, Puebla)"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div className="form-row form-row--2">
                <div className="form-group">
                  <label className="form-label" htmlFor="settings-phone">Teléfono</label>
                  <input
                    id="settings-phone"
                    className="form-input"
                    placeholder="ej. 5512345678"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="settings-email">Correo de contacto</label>
                  <input
                    id="settings-email"
                    type="email"
                    className="form-input"
                    placeholder="contacto@restaurante.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Tarjeta 2: Capacidad y Configuración */}
          <div className="card">
            <h3 style={{ fontWeight: 600, marginBottom: "1.25rem" }}>Capacidad y Configuración</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div className="form-group">
                <label className="form-label" htmlFor="settings-tables">Número de mesas en el restaurante</label>
                <input
                  id="settings-tables"
                  type="number"
                  className="form-input"
                  min={1}
                  max={maxAllowedTables}
                  value={form.tableCount}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      tableCount: Math.min(maxAllowedTables, Math.max(1, parseInt(e.target.value) || 1)),
                    })
                  }
                />
                <span className="text-sm text-muted">
                  Plan actual: <strong>{currentPlan.name}</strong> · máximo {maxAllowedTables} mesas.
                </span>
              </div>

              <div className="form-group">
                <span className="form-label">Tasa de impuesto (IVA)</span>
                <div className="form-static">16% · IVA fijo</div>
                <span className="text-sm text-muted">
                  El IVA se calcula automáticamente al cobrar.
                </span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginTop: "1.5rem", display: "flex", gap: "1rem", alignItems: "center" }}>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Guardando..." : "Guardar configuración"}
          </Button>
          {saved && (
            <span
              className="text-sm inline-status"
              style={{ color: "var(--color-success)" }}
              role="status"
              aria-live="polite"
            >
              <Icon name="check" size={14} />
              Cambios guardados
            </span>
          )}
        </div>
      </form>

      <AureusIntegrationCard restaurantId={profile?.uid ?? null} />

      {/* 📱 TARJETA NUEVA: MENÚ DIGITAL QR */}
      <div className="card">
        <h3 style={{ fontWeight: 600, marginBottom: "0.25rem" }}>Menú Digital QR</h3>
        <p className="text-sm text-muted" style={{ marginBottom: "1.25rem" }}>
          Código QR generado dinámicamente. Escanéalo con tu celular para consultar la carta digital sincronizada con tu inventario de platillos.
        </p>

        <div style={{ display: "flex", gap: "1.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ padding: "12px", background: "#ffffff", border: "1px solid var(--color-border, #e5e7eb)", borderRadius: "8px", display: "inline-block" }}>
            <QRCodeSVG value={publicMenuUrl} size={120} />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", flex: 1 }}>
            <span className="text-sm"><strong>Enlace de visualización:</strong></span>
            <a href={publicMenuUrl} target="_blank" rel="noreferrer" className="text-link" style={{ fontSize: "0.875rem", wordBreak: "break-all" }}>
              {publicMenuUrl}
            </a>
            <p className="text-sm text-muted" style={{ margin: 0 }}>
              Cualquier cambio realizado en la pestaña <strong>Menú</strong> se reflejará instantáneamente en el código QR.
            </p>
          </div>
        </div>
      </div>

      {/* TARJETA REPORTE FINANCIERO POR CORREO */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ fontWeight: 600, marginBottom: "0.25rem" }}>Reporte Financiero Mensual</h3>
            <p className="text-sm text-muted">
              Envía un resumen ejecutivo con el acumulado de ventas, comandas y propinas del mes actual a <strong>{form.email || "tu correo"}</strong>.
            </p>
          </div>
          <Button 
            type="button"
            onClick={handleSendMonthlyReport} 
            variant="outline" 
            disabled={sendingReport}
            style={{ borderColor: "var(--color-primary)", color: "var(--color-primary-hover)", whiteSpace: "nowrap" }}
          >
            {sendingReport ? (
              "Enviando..."
            ) : (
              <span className="inline-status">
                <Icon name="mail" size={16} />
                Enviar reporte ahora
              </span>
            )}
          </Button>
        </div>
        {reportStatus && (
          <div style={{ marginTop: "0.75rem", fontSize: "0.875rem", fontWeight: 500 }}>
            {reportStatus}
          </div>
        )}
      </div>

      {/* Staff Section */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <div>
            <h3 style={{ fontWeight: 600 }}>Personal del Restaurante</h3>
            <p className="text-sm text-muted">
              Meseros, cocineros y administradores con acceso operativo. Cada
              alta se sincroniza con AureusERP.
            </p>
          </div>
          {!showAddForm && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <Button
                onClick={handleSyncStaff}
                variant="outline"
                disabled={syncingStaff || staffMembers.length === 0}
              >
                <Icon name="sync" size={15} />
                {syncingStaff ? "Sincronizando..." : "Sincronizar al ERP"}
              </Button>
              <Button onClick={() => setShowAddForm(true)} variant="outline">
                + Agregar miembro
              </Button>
            </div>
          )}
        </div>

        {staffSyncMessage && (
          <p
            className="text-sm text-muted"
            role="status"
            aria-live="polite"
            style={{ marginBottom: "1rem" }}
          >
            {staffSyncMessage}
          </p>
        )}

        {showAddForm ? (
          <form
            onSubmit={handleAddStaff}
            style={{
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-sm)",
              padding: "1.25rem",
              background: "var(--color-bg)",
              maxWidth: "500px",
            }}
          >
            <h4 style={{ fontWeight: 600, marginBottom: "1rem" }}>Registrar miembro de personal</h4>
            {staffError && (
              <div style={{ background: "var(--color-danger-light)", color: "var(--color-danger)", padding: "0.5rem 0.75rem", borderRadius: "var(--radius-sm)", fontSize: "0.875rem", marginBottom: "1rem", fontWeight: 500 }}>
                {staffError}
              </div>
            )}
            {staffSuccess && (
              <div style={{ background: "var(--color-success-light)", color: "var(--color-success)", padding: "0.5rem 0.75rem", borderRadius: "var(--radius-sm)", fontSize: "0.875rem", marginBottom: "1rem", fontWeight: 500 }}>
                {staffSuccess}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div className="form-group">
                <label className="form-label" htmlFor="staffName">Nombre completo</label>
                <input
                  id="staffName"
                  type="text"
                  className="form-input"
                  placeholder="Juan Pérez"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  required
                  disabled={submittingStaff}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="staffEmail">Correo electrónico</label>
                <input
                  id="staffEmail"
                  type="email"
                  className="form-input"
                  placeholder="juan@restaurante.com"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  required
                  disabled={submittingStaff}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="staffPosition">Puesto</label>
                <select
                  id="staffPosition"
                  className="form-select"
                  value={staffPosition}
                  onChange={(e) =>
                    setStaffPosition(e.target.value as EmployeePosition)
                  }
                  disabled={submittingStaff}
                >
                  <option value="waiter">Mesero</option>
                  <option value="cook">Cocinero</option>
                  <option value="cashier">Cajero</option>
                  <option value="admin">Administrador</option>
                  <option value="other">Otro</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="staffPassword">Contraseña de acceso</label>
                <input
                  id="staffPassword"
                  type="password"
                  className="form-input"
                  placeholder="Mínimo 8 caracteres"
                  minLength={8}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  required
                  disabled={submittingStaff}
                />
              </div>
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                <Button type="button" variant="outline" onClick={() => setShowAddForm(false)} disabled={submittingStaff}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" disabled={submittingStaff}>
                  {submittingStaff ? "Registrando..." : "Crear cuenta"}
                </Button>
              </div>
            </div>
          </form>
        ) : loadingStaff ? (
          <div className="text-sm text-muted">Cargando personal...</div>
        ) : staffMembers.length === 0 ? (
          <div className="text-sm text-muted" style={{ padding: "1rem 0" }}>
            No hay miembros de personal registrados aún.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9375rem" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid var(--color-border)", color: "var(--color-text-muted)", fontWeight: 600 }}>
                  <th style={{ padding: "0.75rem 0.5rem" }}>Nombre</th>
                  <th style={{ padding: "0.75rem 0.5rem" }}>Correo</th>
                  <th style={{ padding: "0.75rem 0.5rem" }}>Puesto</th>
                  <th style={{ padding: "0.75rem 0.5rem" }}>Estado</th>
                  <th style={{ padding: "0.75rem 0.5rem" }}>Fecha de alta</th>
                  <th style={{ padding: "0.75rem 0.5rem", textAlign: "right" }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {staffMembers.map((m) => (
                  <tr key={m.uid} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "0.75rem 0.5rem", fontWeight: 500 }}>{m.name}</td>
                    <td style={{ padding: "0.75rem 0.5rem" }}>{m.email}</td>
                    <td style={{ padding: "0.75rem 0.5rem" }}>
                      <span className="badge badge--neutral" style={{ fontSize: "0.7rem" }}>
                        {m.position ?? "waiter"}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 0.5rem" }}>
                      <span
                        className="badge badge--neutral"
                        style={{
                          fontSize: "0.7rem",
                          color:
                            m.status === "INACTIVE"
                              ? "var(--color-danger)"
                              : "var(--color-success)",
                        }}
                      >
                        {m.status ?? "ACTIVE"}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 0.5rem", color: "var(--color-text-muted)", fontSize: "0.875rem" }}>
                      {new Date(m.createdAt).toLocaleDateString("es-MX", { year: "numeric", month: "short", day: "numeric" })}
                    </td>
                    <td style={{ padding: "0.75rem 0.5rem", textAlign: "right" }}>
                      <button
                        onClick={() => handleRevokeStaff(m.uid, m.name)}
                        disabled={revokingId === m.uid}
                        style={{
                          background: "transparent",
                          border: "1px solid var(--color-danger, #ef4444)",
                          color: "var(--color-danger, #ef4444)",
                          padding: "0.35rem 0.75rem",
                          borderRadius: "4px",
                          fontSize: "0.8rem",
                          cursor: "pointer",
                          fontWeight: 500,
                        }}
                      >
                        {revokingId === m.uid ? (
                          "Revocando..."
                        ) : (
                          <span className="inline-status">
                            <Icon name="trash" size={15} />
                            Revocar acceso
                          </span>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}