"use client";

import { useMemo, useState, useEffect } from "react";
import { formatCurrency } from "@/lib/store";
import { useFirestore } from "@/lib/FirestoreContext";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { Button } from "@/components/ui/Button";
import type { SaleRecord } from "@/lib/types";

const ORDER_STATUS_LABELS: Record<string, string> = {
  pendiente: "Pendiente",
  cocinando: "En cocina",
  entregado: "Entregado",
  por_pagar: "Por cobrar",
};

export function ReportsView() {
  const { restaurantId, activeOrders } = useFirestore();
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState<SaleRecord[]>([]);

  // Filter states
  const [filterType, setFilterType] = useState<"day" | "week" | "month" | "custom">("day");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [hourlyMetric, setHourlyMetric] = useState<"orders" | "revenue">("orders");

  // Fetch sales history dynamically according to range selection
  useEffect(() => {
    if (!restaurantId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let startIso = "";
    let endIso = "";

    if (filterType === "day") {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      startIso = today.toISOString();
    } else if (filterType === "week") {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      weekAgo.setHours(0, 0, 0, 0);
      startIso = weekAgo.toISOString();
    } else if (filterType === "month") {
      const monthAgo = new Date();
      monthAgo.setDate(monthAgo.getDate() - 30);
      monthAgo.setHours(0, 0, 0, 0);
      startIso = monthAgo.toISOString();
    } else if (filterType === "custom") {
      if (customStart) {
        const start = new Date(customStart + "T00:00:00");
        startIso = start.toISOString();
      }
      if (customEnd) {
        const end = new Date(customEnd + "T23:59:59");
        endIso = end.toISOString();
      }
    }

    const constraints = [where("restaurantId", "==", restaurantId)];

    if (startIso) {
      constraints.push(where("closedAt", ">=", startIso));
    }
    if (endIso) {
      constraints.push(where("closedAt", "<=", endIso));
    }

    const q = query(collection(db, "sales_history"), ...constraints);

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SaleRecord, "id">),
        }));

        docs.sort((a, b) => a.closedAt.localeCompare(b.closedAt));

        setSales(docs);
        setLoading(false);
      },
      (err) => {
        console.error("Sales query error:", err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [restaurantId, filterType, customStart, customEnd]);

  // Compute metrics from fetched sales
  const metrics = useMemo(() => {
    if (sales.length === 0) {
      return {
        totalSales: 0,
        totalTips: 0,
        ordersToday: 0,
        averageTicket: 0,
        topDishes: [] as { name: string; quantity: number; revenue: number }[],
        chartData: [] as { label: string; amount: number }[],
      };
    }

    const totalSales = sales.reduce((s, r) => s + r.totalAmount, 0);
    const totalTips = sales.reduce((s, r) => {
      const rec = r as SaleRecord & { tip?: number; propina?: number };
      return s + (rec.tip ?? rec.propina ?? 0);
    }, 0);
    const ordersToday = sales.length;
    const averageTicket = ordersToday > 0 ? totalSales / ordersToday : 0;

    // Top dishes
    const dishMap = new Map<string, { quantity: number; revenue: number }>();
    sales.forEach((record) => {
      record.items.forEach((item) => {
        const existing = dishMap.get(item.nombre) ?? { quantity: 0, revenue: 0 };
        dishMap.set(item.nombre, {
          quantity: existing.quantity + item.cantidad,
          revenue: existing.revenue + item.precioUnitario * item.cantidad,
        });
      });
    });
    const topDishes = Array.from(dishMap.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // Grouping
    const isSingleDay =
      filterType === "day" || (filterType === "custom" && customStart && customStart === customEnd);
    const groupMap = new Map<string, number>();

    sales.forEach((record) => {
      let key = "";
      const dateObj = new Date(record.closedAt);
      if (isSingleDay) {
        const hourStr = String(dateObj.getHours()).padStart(2, "0");
        key = `${hourStr}:00`;
      } else {
        const dayStr = String(dateObj.getDate()).padStart(2, "0");
        const monthStr = String(dateObj.getMonth() + 1).padStart(2, "0");
        key = `${dayStr}/${monthStr}`;
      }
      groupMap.set(key, (groupMap.get(key) ?? 0) + record.totalAmount);
    });

    const chartData = Array.from(groupMap.entries())
      .map(([label, amount]) => ({ label, amount }))
      .sort((a, b) => a.label.localeCompare(b.label));

    return { totalSales, totalTips, ordersToday, averageTicket, topDishes, chartData };
  }, [sales, filterType, customStart, customEnd]);

  const maxSales = useMemo(() => {
    if (metrics.chartData.length === 0) return 1;
    return Math.max(...metrics.chartData.map((s) => s.amount));
  }, [metrics.chartData]);

  const isSingleDay =
    filterType === "day" || (filterType === "custom" && customStart && customStart === customEnd);

  const hourlyBreakdown = useMemo(() => {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      orders: 0,
      sales: 0,
    }));

    sales.forEach((record) => {
      const hour = new Date(record.closedAt).getHours();
      const bucket = buckets[hour];
      if (!bucket) return;
      bucket.orders += 1;
      bucket.sales += record.totalAmount;
    });

    return buckets;
  }, [sales]);

  const hourlySummary = useMemo(() => {
    const totalOrders = hourlyBreakdown.reduce((sum, bucket) => sum + bucket.orders, 0);
    const peak = hourlyBreakdown.reduce(
      (best, bucket) => (bucket.orders > best.orders ? bucket : best),
      { hour: 0, orders: 0, sales: 0 }
    );
    const maxValue = Math.max(
      1,
      ...hourlyBreakdown.map((bucket) =>
        hourlyMetric === "orders" ? bucket.orders : bucket.sales
      )
    );

    return { totalOrders, peak, maxValue };
  }, [hourlyBreakdown, hourlyMetric]);

  const staffSales = useMemo(() => {
    const map = new Map<
      string,
      { name: string; orders: number; total: number; tips: number }
    >();

    sales.forEach((record) => {
      const name = record.poolStaffName || record.poolStaff || "Sin asignar";
      const current = map.get(name) ?? {
        name,
        orders: 0,
        total: 0,
        tips: 0,
      };
      current.orders += 1;
      current.total += record.totalAmount;
      current.tips +=
        (record as SaleRecord & { tip?: number; propina?: number }).tip ??
        (record as SaleRecord & { tip?: number; propina?: number }).propina ??
        0;
      map.set(name, current);
    });

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [sales]);

  const activeTeam = useMemo(
    () =>
      [...activeOrders].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
    [activeOrders]
  );

  function handleExportHourlyCsv() {
    const header = ["Hora", "Ordenes", "Ventas", "Ticket promedio"];
    const rows = hourlyBreakdown.map((bucket) => [
      `${String(bucket.hour).padStart(2, "0")}:00`,
      String(bucket.orders),
      bucket.sales.toFixed(2),
      (bucket.orders > 0 ? bucket.sales / bucket.orders : 0).toFixed(2),
    ]);
    const csv = [header, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ordenes-por-hora-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      {/* ── Filter Selector ────────────────────────────────────────────────── */}
      <div className="card" style={{ marginBottom: "1.5rem" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "1rem",
          }}
        >
          <div>
            <h3 style={{ fontWeight: 600, fontSize: "1.1rem" }}>Rango de Reporte</h3>
            <p className="text-sm text-muted">Filtra y visualiza el historial de ventas del negocio</p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
            <div className="segmented" role="group" aria-label="Rango de reporte">
              {[
                { id: "day", label: "Hoy" },
                { id: "week", label: "Semana" },
                { id: "month", label: "Mes" },
                { id: "custom", label: "Personalizado" },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`segmented__item ${
                    filterType === option.id ? "segmented__item--active" : ""
                  }`}
                  onClick={() => setFilterType(option.id as typeof filterType)}
                  aria-pressed={filterType === option.id}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {filterType === "custom" && (
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <input
                  type="date"
                  className="form-input"
                  style={{ padding: "0.35rem 0.625rem", fontSize: "0.875rem" }}
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  aria-label="Fecha inicio"
                />
                <span className="text-muted">al</span>
                <input
                  type="date"
                  className="form-input"
                  style={{ padding: "0.35rem 0.625rem", fontSize: "0.875rem" }}
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  aria-label="Fecha fin"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Cargando métricas..." />
      ) : (
        <>
          {/* ── KPI cards ──────────────────────────────────────────────────────── */}
          <div className="grid grid--4" style={{ marginBottom: "1.5rem" }}>
            <div className="stat-card">
              <div className="stat-card__label">Ventas totales</div>
              <div className="stat-card__value">{formatCurrency(metrics.totalSales)}</div>
              <div className="stat-card__meta">Sin IVA ni propinas</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Ingreso por propinas</div>
              <div className="stat-card__value">{formatCurrency(metrics.totalTips)}</div>
              <div className="stat-card__meta">Acumulado para el personal</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Órdenes concretadas</div>
              <div className="stat-card__value">{metrics.ordersToday}</div>
              <div className="stat-card__meta">En el periodo seleccionado</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Ticket promedio</div>
              <div className="stat-card__value">{formatCurrency(metrics.averageTicket)}</div>
              <div className="stat-card__meta">Por comanda cerrada</div>
            </div>
          </div>

          <div className="grid grid--2">
            {/* Vertical Bar Chart (Elevated Bars) */}
            <div className="card">
              <h3 style={{ fontWeight: 600, marginBottom: "1.25rem" }}>
                {isSingleDay ? "Ventas por hora" : "Ventas por fecha"}
              </h3>
              {metrics.chartData.length === 0 ? (
                <EmptyState
                  title="Sin ventas en este rango"
                  description="Cambia el periodo o registra una venta para ver la gráfica."
                />
              ) : (
                <div style={{ overflowX: "auto", width: "100%", paddingBottom: "0.5rem" }}>
                  <div
                    style={{
                      minWidth: metrics.chartData.length * 50 > 300 ? `${metrics.chartData.length * 55}px` : "100%",
                      display: "flex",
                      gap: "0.85rem",
                      alignItems: "flex-end",
                      height: "220px",
                      paddingTop: "1.75rem",
                      borderBottom: "2px solid var(--color-border, #e2e8f0)",
                    }}
                  >
                    {metrics.chartData.map((entry) => {
                      const heightPercent = Math.max((entry.amount / maxSales) * 100, 6);
                      return (
                        <div
                          key={entry.label}
                          style={{
                            flex: 1,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            height: "100%",
                            justifyContent: "flex-end",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.7rem",
                              fontWeight: 700,
                              color: "var(--color-text, #1e293b)",
                              marginBottom: "0.3rem",
                              whiteSpace: "nowrap",
                            }}
                          >
                            ${entry.amount >= 1000 ? `${(entry.amount / 1000).toFixed(1)}k` : Math.round(entry.amount)}
                          </span>

                          <div
                            style={{
                              width: "100%",
                              maxWidth: "36px",
                              height: `${heightPercent}%`,
                              background: "linear-gradient(180deg, var(--color-accent) 0%, var(--color-primary) 100%)",
                              borderRadius: "6px 6px 0 0",
                              transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                              boxShadow: "0 4px 6px -1px rgba(232, 93, 4, 0.2)",
                              cursor: "pointer",
                            }}
                            title={`${entry.label}: ${formatCurrency(entry.amount)}`}
                          />

                          <span
                            style={{
                              marginTop: "0.5rem",
                              fontSize: "0.75rem",
                              fontWeight: 600,
                              color: "var(--color-text-muted, #64748b)",
                            }}
                          >
                            {entry.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Top dishes */}
            <div className="card">
              <h3 style={{ fontWeight: 600, marginBottom: "1rem" }}>Platillos más vendidos</h3>
              {metrics.topDishes.length === 0 ? (
                <EmptyState
                  title="Sin platillos vendidos"
                  description="Aún no hay comandas cerradas en el periodo."
                />
              ) : (
                <div className="reports-scroll-wrapper card-table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Platillo</th>
                        <th>Cant.</th>
                        <th>Ingresos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {metrics.topDishes.map((dish, i) => (
                        <tr key={dish.name}>
                          <td>{i + 1}</td>
                          <td>{dish.name}</td>
                          <td>{dish.quantity}</td>
                          <td>{formatCurrency(dish.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid--2 reports-team" style={{ marginTop: "1.5rem" }}>
            <div className="card">
              <div className="reports-team__header">
                <div>
                  <h3 className="reports-team__title">Equipo en turno</h3>
                  <p className="hourly-card__meta">
                    Órdenes activas y la persona que las atiende.
                  </p>
                </div>
                <span className="badge badge--neutral">
                  {activeTeam.length} activas
                </span>
              </div>

              {activeTeam.length === 0 ? (
                <EmptyState
                  title="Sin órdenes activas"
                  description="Las mesas abiertas aparecerán aquí con su responsable."
                />
              ) : (
                <div className="card-table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Mesero</th>
                        <th>Mesa</th>
                        <th>Estado</th>
                        <th>Total</th>
                        <th>Inicio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeTeam.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <strong>
                              {order.poolStaffName || "Sin asignar"}
                            </strong>
                          </td>
                          <td>Mesa {order.mesaNumero}</td>
                          <td>{ORDER_STATUS_LABELS[order.status] ?? order.status}</td>
                          <td>{formatCurrency(order.totalAmount)}</td>
                          <td>
                            {new Date(order.createdAt).toLocaleTimeString("es-MX", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="reports-team__header">
                <div>
                  <h3 className="reports-team__title">Ventas por mesero</h3>
                  <p className="hourly-card__meta">
                    Acumulado del periodo seleccionado.
                  </p>
                </div>
                <span className="badge badge--neutral">
                  {staffSales.length} personas
                </span>
              </div>

              {staffSales.length === 0 ? (
                <EmptyState
                  title="Sin ventas por mesero"
                  description="Cuando se cierren cuentas, aquí se verá el acumulado por persona."
                />
              ) : (
                <div className="card-table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Mesero</th>
                        <th>Órdenes</th>
                        <th>Ventas</th>
                        <th>Propinas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffSales.map((staff) => (
                        <tr key={staff.name}>
                          <td>
                            <strong>{staff.name}</strong>
                          </td>
                          <td>{staff.orders}</td>
                          <td>{formatCurrency(staff.total)}</td>
                          <td>{formatCurrency(staff.tips)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="card hourly-card">
            <div className="hourly-card__header">
              <div>
                <h3 className="hourly-card__title">Órdenes por hora</h3>
                <p className="hourly-card__meta">
                  {isSingleDay
                    ? "Distribución del día seleccionado."
                    : "Suma de todos los días del periodo seleccionado."}
                  {hourlySummary.totalOrders > 0 &&
                    ` Hora pico: ${String(hourlySummary.peak.hour).padStart(2, "0")}:00 (${hourlySummary.peak.orders} órdenes).`}
                </p>
              </div>

              <div className="hourly-card__actions">
                <div className="segmented" role="group" aria-label="Métrica por hora">
                  <button
                    type="button"
                    className={`segmented__item ${
                      hourlyMetric === "orders" ? "segmented__item--active" : ""
                    }`}
                    onClick={() => setHourlyMetric("orders")}
                    aria-pressed={hourlyMetric === "orders"}
                  >
                    Órdenes
                  </button>
                  <button
                    type="button"
                    className={`segmented__item ${
                      hourlyMetric === "revenue" ? "segmented__item--active" : ""
                    }`}
                    onClick={() => setHourlyMetric("revenue")}
                    aria-pressed={hourlyMetric === "revenue"}
                  >
                    Ventas
                  </button>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportHourlyCsv}
                  disabled={hourlySummary.totalOrders === 0}
                >
                  Descargar CSV
                </Button>
              </div>
            </div>

            {hourlySummary.totalOrders === 0 ? (
              <EmptyState
                title="Sin órdenes en el periodo"
                description="Registra una venta para ver la distribución por hora."
              />
            ) : (
              <div
                className="hourly-bars"
                role="img"
                aria-label={`${
                  hourlyMetric === "orders" ? "Órdenes" : "Ventas"
                } por hora del periodo seleccionado`}
              >
                {hourlyBreakdown.map((bucket) => {
                  const value =
                    hourlyMetric === "orders" ? bucket.orders : bucket.sales;
                  const height = Math.max(
                    (value / hourlySummary.maxValue) * 100,
                    value > 0 ? 6 : 2
                  );

                  return (
                    <div
                      key={bucket.hour}
                      className="hourly-bar"
                      title={`${String(bucket.hour).padStart(2, "0")}:00 · ${
                        bucket.orders
                      } órdenes · ${formatCurrency(bucket.sales)}`}
                    >
                      <span className="hourly-bar__value">
                        {value > 0
                          ? hourlyMetric === "orders"
                            ? bucket.orders
                            : value >= 1000
                            ? `${(value / 1000).toFixed(1)}k`
                            : Math.round(value)
                          : ""}
                      </span>
                      <div className="hourly-bar__track">
                        <div
                          className={`hourly-bar__fill ${
                            value === 0 ? "hourly-bar__fill--empty" : ""
                          }`}
                          style={{ height: `${height}%` }}
                        />
                      </div>
                      <span className="hourly-bar__label">
                        {String(bucket.hour).padStart(2, "0")}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}