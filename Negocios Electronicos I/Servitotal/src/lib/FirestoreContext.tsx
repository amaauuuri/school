"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import {
  initRestaurantIfNeeded,
  subscribeRestaurant,
  subscribeMenu,
  subscribeActiveOrders,
  subscribeTodaySales,
  addMenuItem as fsAddMenuItem,
  updateMenuItem as fsUpdateMenuItem,
  deleteMenuItem as fsDeleteMenuItem,
  updateRestaurantConfig as fsUpdateRestaurantConfig,
  createOrder as fsCreateOrder,
  updateOrderItems as fsUpdateOrderItems,
  updateOrderStatus as fsUpdateOrderStatus,
  closeOrderAndRecord as fsCloseOrderAndRecord,
  importMenuItemsBatch as fsImportMenuItemsBatch,
  updateOrderDolibarrSync as fsUpdateOrderDolibarrSync,
} from "./firestoreService";
import { buildDolibarrPayload, syncSaleToDolibarr } from "./dolibarrSync";
import type {
  DolibarrSyncMeta,
  GlobalOrder,
  MenuItem,
  MenuCategory,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  RestaurantConfig,
  RestaurantDoc,
  SaleRecord,
} from "./types";

// ─── Context shape ────────────────────────────────────────────────────────────

interface FirestoreContextType {
  // Data
  restaurantId: string | null;
  restaurantConfig: RestaurantDoc | null;
  menu: MenuItem[];
  activeOrders: GlobalOrder[];
  salesHistory: SaleRecord[];
  loadingData: boolean;

  // Menu actions
  addMenuItem: (item: Omit<MenuItem, "id">) => Promise<string>;
  updateMenuItem: (id: string, updates: Partial<Omit<MenuItem, "id">>) => Promise<void>;
  deleteMenuItem: (id: string) => Promise<void>;
  importMenuItemsBatch: (
    items: Omit<MenuItem, "id">[]
  ) => Promise<Array<{ id: string; item: Omit<MenuItem, "id"> }>>;

  // Config actions
  updateRestaurantConfig: (data: Partial<RestaurantConfig>) => Promise<void>;

  // Order actions
  createOrder: (
    mesaNumero: number,
    items: OrderItem[],
    staffUid: string,
    staffName?: string
  ) => Promise<string>;
  updateOrderItems: (orderId: string, items: OrderItem[]) => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  closeOrderAndRecord: (order: GlobalOrder, paymentMethod: PaymentMethod, tipAmount?: number) => Promise<void>;
}

const FirestoreContext = createContext<FirestoreContextType | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function FirestoreProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();

  const [restaurantConfig, setRestaurantConfig] = useState<RestaurantDoc | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [activeOrders, setActiveOrders] = useState<GlobalOrder[]>([]);
  const [salesHistory, setSalesHistory] = useState<SaleRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const restaurantId = useMemo(() => {
    if (!profile) return null;
    if (profile.role === "ADMIN") return user?.uid ?? null;
    return (profile as any).restaurantId ?? null;
  }, [profile, user]);

  useEffect(() => {
    if (!restaurantId || !profile || !user) {
      setLoadingData(false);
      return;
    }

    setLoadingData(true);

    const { name = "", email = "", restaurantName = "Mi Restaurante", role } = profile;

    if (role === "ADMIN") {
      initRestaurantIfNeeded(restaurantId, {
        name,
        email,
        restaurantName,
      }).catch(console.error);
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      subscribeRestaurant(restaurantId, (data) => {
        setRestaurantConfig(data);
        setLoadingData(false);
      })
    );

    unsubs.push(subscribeMenu(restaurantId, setMenu));

    unsubs.push(subscribeActiveOrders(restaurantId, setActiveOrders));

    if (role === "ADMIN") {
      unsubs.push(subscribeTodaySales(restaurantId, setSalesHistory));
    }

    return () => unsubs.forEach((u) => u());
  }, [restaurantId, profile?.role, user?.uid]);

  
  // ─── Actions (memoized, bound to restaurantId) ──────────────────────────────

  const addMenuItem = useCallback(
    async (item: Omit<MenuItem, "id">) => {
      if (!restaurantId) return "";
      return await fsAddMenuItem(restaurantId, item);
    },
    [restaurantId]
  );

  const updateMenuItem = useCallback(
    async (id: string, updates: Partial<Omit<MenuItem, "id">>) => {
      if (!restaurantId) return;
      await fsUpdateMenuItem(restaurantId, id, updates);
    },
    [restaurantId]
  );

  const deleteMenuItem = useCallback(
    async (id: string) => {
      if (!restaurantId) return;
      await fsDeleteMenuItem(restaurantId, id);
    },
    [restaurantId]
  );

  const importMenuItemsBatch = useCallback(
    async (items: Omit<MenuItem, "id">[]) => {
      if (!restaurantId) return [];
      return await fsImportMenuItemsBatch(restaurantId, items);
    },
    [restaurantId]
  );

  const updateRestaurantConfig = useCallback(
    async (data: Partial<RestaurantConfig>) => {
      if (!restaurantId) return;
      await fsUpdateRestaurantConfig(restaurantId, data);
    },
    [restaurantId]
  );

  const createOrder = useCallback(
    async (
      mesaNumero: number,
      items: OrderItem[],
      staffUid: string,
      staffName?: string
    ) => {
      if (!restaurantId) return "";
      return await fsCreateOrder(
        restaurantId,
        mesaNumero,
        items,
        staffUid,
        staffName
      );
    },
    [restaurantId]
  );

  const updateOrderItems = useCallback(
    async (orderId: string, items: OrderItem[]) => {
      await fsUpdateOrderItems(orderId, items);
    },
    []
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      await fsUpdateOrderStatus(orderId, status);
    },
    []
  );

  const closeOrderAndRecord = useCallback(
    async (order: GlobalOrder, paymentMethod: PaymentMethod, tipAmount: number = 0) => {
      const taxRate = restaurantConfig?.taxRate ?? 0.16;

      // 1. Operación crítica: cerrar la venta en Firestore.
      await fsCloseOrderAndRecord(order, paymentMethod, taxRate, tipAmount);

      // 2. Sincronización best-effort: NO se espera, NO bloquea la UI.
      void (async () => {
        const result = await syncSaleToDolibarr(
          buildDolibarrPayload(
            order,
            paymentMethod,
            tipAmount,
            taxRate,
            restaurantConfig
              ? {
                  name: restaurantConfig.name,
                  address: restaurantConfig.address,
                  phone: restaurantConfig.phone,
                  email: restaurantConfig.email,
                }
              : undefined
          )
        );

        const syncedAt = new Date().toISOString();
        const status =
          result.status ?? (result.ok ? "fully_paid" : "failed");

        const meta: DolibarrSyncMeta = {
          status,
          refExt: result.refExt ?? `SERVITOTAL-${order.id}`,
          syncedAt,
          ...(result.orderId ? { orderId: result.orderId } : {}),
          ...(result.invoiceId ? { invoiceId: result.invoiceId } : {}),
          ...(result.invoiceRef ? { invoiceRef: result.invoiceRef } : {}),
          ...(result.paymentId ? { paymentId: result.paymentId } : {}),
          ...(result.steps ? { steps: result.steps } : {}),
          ...(result.failedStep ? { failedStep: result.failedStep } : {}),
          ...(typeof result.validated === "boolean"
            ? { validated: result.validated }
            : {}),
          ...(status === "failed" || result.error
            ? { error: result.error ?? "Error desconocido" }
            : {}),
        };

        // Trazabilidad; si falla el update no afecta al cobro.
        fsUpdateOrderDolibarrSync(order.id, meta).catch(() => {});

        if (status === "failed") {
          console.error("[dolibarr-sync] Venta no sincronizada:", result.error);
        } else if (status !== "fully_paid" && status !== "skipped") {
          console.warn(
            `[dolibarr-sync] Sincronización parcial (${status}):`,
            result.error ?? "sin detalle"
          );
        }
      })().catch((err) => {
        console.error("[dolibarr-sync] Error inesperado:", err);
      });
    },
    [restaurantConfig]
  );

  const value = useMemo<FirestoreContextType>(
    () => ({
      restaurantId,
      restaurantConfig,
      menu,
      activeOrders,
      salesHistory,
      loadingData,
      addMenuItem,
      updateMenuItem,
      deleteMenuItem,
      importMenuItemsBatch,
      updateRestaurantConfig,
      createOrder,
      updateOrderItems,
      updateOrderStatus,
      closeOrderAndRecord,
    }),
    [
      restaurantId,
      restaurantConfig,
      menu,
      activeOrders,
      salesHistory,
      loadingData,
      addMenuItem,
      updateMenuItem,
      deleteMenuItem,
      importMenuItemsBatch,
      updateRestaurantConfig,
      createOrder,
      updateOrderItems,
      updateOrderStatus,
      closeOrderAndRecord,
    ]
  );

  return (
    <FirestoreContext.Provider value={value}>
      {children}
    </FirestoreContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useFirestore() {
  const ctx = useContext(FirestoreContext);
  if (!ctx) throw new Error("useFirestore must be used within FirestoreProvider");
  return ctx;
}