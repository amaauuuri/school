"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { Icon } from "@/components/ui/Icon";
import { formatCurrency } from "@/lib/store";
import { useFirestore } from "@/lib/FirestoreContext";
import { syncMenuBatch, syncMenuProduct } from "@/lib/integrations/menuSync";
import type { MenuItem } from "@/lib/types";

const DEFAULT_CATEGORIES = ["Alimentos", "Bebidas", "Postres"];

function normalizeCategories(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_CATEGORIES;
  return raw.map((item) => (typeof item === "string" ? item : (item as { name: string }).name)).filter(Boolean);
}

const EMPTY_FORM = {
  name: "",
  description: "",
  price: "",
  category: "Alimentos",
  available: true,
  sku: "",
};

// Helper de parseo CSV
function parseCSV(text: string): any[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) return [];

  const splitCSVRow = (rowText: string) => {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < rowText.length; i++) {
      const char = rowText[i];
      if (char === '"' || char === "'") {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = splitCSVRow(lines[0]).map((h) =>
    h.replace(/^['"]|['"]$/g, "").toLowerCase().trim()
  );
  const items: any[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitCSVRow(lines[i]);
    const item: Record<string, any> = {};
    headers.forEach((header, index) => {
      const val = values[index] ? values[index].replace(/^['"]|['"]$/g, "").trim() : "";
      item[header] = val;
    });
    items.push(item);
  }
  return items;
}

export function MenuManagementView() {
  const {
    menu,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    importMenuItemsBatch,
    restaurantConfig,
    updateRestaurantConfig,
    loadingData,
    restaurantId,
  } = useFirestore();

  // Create / Edit states
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [syncingMenu, setSyncingMenu] = useState(false);
  const [menuSyncStatus, setMenuSyncStatus] = useState("");

  // Import states
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [parsedItems, setParsedItems] = useState<
    Array<Omit<MenuItem, "id"> & { error?: string }>
  >([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [localCategories, setLocalCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [newCatName, setNewCatName] = useState("");
  const [editingCatIndex, setEditingCatIndex] = useState<number | null>(null);
  const [editingCatValue, setEditingCatValue] = useState("");

  const categoriesList = normalizeCategories((restaurantConfig as { customCategories?: unknown })?.customCategories);

  useEffect(() => {
    setLocalCategories(categoriesList);
  }, [restaurantConfig]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, category: categoriesList[0] || "Alimentos" });
    setModalOpen(true);
  }

  function openEdit(item: MenuItem) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      description: item.description,
      price: String(item.price),
      category: item.category,
      available: item.available,
      sku: item.sku ?? "",
    });
    setModalOpen(true);
  }

  function openDeleteConfirm(item: MenuItem) {
    setDeletingItem(item);
    setDeleteModalOpen(true);
  }

  function showSyncStatus(message: string, duration = 6000) {
    setMenuSyncStatus(message);
    if (duration > 0) {
      window.setTimeout(() => setMenuSyncStatus(""), duration);
    }
  }

  async function handleSave() {
    const price = parseFloat(form.price);
    if (!form.name || isNaN(price)) return;
    setSaving(true);
    try {
      const payload: Omit<MenuItem, "id"> = {
        name: form.name,
        description: form.description,
        price,
        category: form.category,
        available: form.available,
        sku: form.sku.trim(),
      };

      let itemId = editingId;
      if (editingId) {
        await updateMenuItem(editingId, payload);
      } else {
        itemId = await addMenuItem(payload);
        if (!itemId) {
          throw new Error("No hay un restaurante activo para guardar el platillo.");
        }
      }

      setModalOpen(false);

      if (!itemId || !restaurantId) {
        showSyncStatus("Platillo guardado. No hay restaurante para enviarlo al ERP.");
        return;
      }

      const originalItem = editingId
        ? menu.find((entry) => entry.id === editingId)
        : undefined;
      const savedItem: MenuItem = {
        id: itemId,
        ...payload,
        ...(originalItem?.recipe ? { recipe: originalItem.recipe } : {}),
        ...(originalItem?.aureusProductId
          ? { aureusProductId: originalItem.aureusProductId }
          : {}),
      };
      const result = await syncMenuProduct({
        restaurantId,
        restaurantName: restaurantConfig?.name,
        item: savedItem,
        action: "upsert",
      });

      if (!result.ok) {
        showSyncStatus(
          `Platillo guardado. No se pudo enviar al ERP: ${
            result.error || "error desconocido"
          }. El evento se reintentará automáticamente.`,
          9000
        );
        return;
      }

      const updates: Partial<Omit<MenuItem, "id">> = {};
      const numericProductId = Number(result.productId);
      if (Number.isFinite(numericProductId) && numericProductId > 0) {
        updates.aureusProductId = numericProductId;
      }
      if (result.sku) updates.sku = result.sku;
      if (Object.keys(updates).length > 0) {
        await updateMenuItem(itemId, updates);
      }

      showSyncStatus(
        result.queued
          ? `Platillo guardado. En cola para AureusERP: ${
              result.warning ?? "se procesará automáticamente."
            }`
          : "Platillo guardado y sincronizado con AureusERP."
      );
    } catch (err) {
      console.error("Menu save error:", err);
      showSyncStatus(
        err instanceof Error
          ? `No se pudo guardar el platillo: ${err.message}`
          : "No se pudo guardar el platillo.",
        9000
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingItem) return;
    setSaving(true);
    try {
      let warning = "";

      if (restaurantId) {
        const result = await syncMenuProduct({
          restaurantId,
          restaurantName: restaurantConfig?.name,
          item: deletingItem,
          action: "delete",
        });

        if (!result.ok) {
          warning = `El platillo se eliminó localmente, pero el ERP rechazó la baja: ${
            result.error || "error desconocido"
          }`;
        } else if (result.queued) {
          warning = `El platillo se eliminó localmente; la baja quedó en cola para AureusERP: ${
            result.warning ?? "se procesará automáticamente."
          }`;
        }
      }

      await deleteMenuItem(deletingItem.id);
      setDeleteModalOpen(false);
      setDeletingItem(null);
      showSyncStatus(warning || "Platillo eliminado y actualizado en AureusERP.", 9000);
    } catch (err) {
      console.error("Menu delete error:", err);
      showSyncStatus(
        err instanceof Error
          ? `No se pudo eliminar el platillo: ${err.message}`
          : "No se pudo eliminar el platillo.",
        9000
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(item: MenuItem) {
    const nextAvailable = !item.available;
    try {
      await updateMenuItem(item.id, { available: nextAvailable });

      if (!restaurantId) return;

      const result = await syncMenuProduct({
        restaurantId,
        restaurantName: restaurantConfig?.name,
        item: { ...item, available: nextAvailable },
        action: "upsert",
      });

      if (!result.ok) {
        showSyncStatus(
          `Disponibilidad guardada; no se pudo actualizar el ERP: ${
            result.error || "error desconocido"
          }. Se reintentará automáticamente.`,
          9000
        );
        return;
      }

      const updates: Partial<Omit<MenuItem, "id">> = {};
      const numericId = Number(result.productId);
      if (Number.isFinite(numericId) && numericId > 0) {
        updates.aureusProductId = numericId;
      }
      if (result.sku) updates.sku = result.sku;
      if (Object.keys(updates).length > 0) {
        await updateMenuItem(item.id, updates);
      }
    } catch (err) {
      console.error("Menu availability sync error:", err);
      showSyncStatus(
        "No se pudo actualizar la disponibilidad del platillo.",
        9000
      );
    }
  }

  async function handleSyncMenuToErp() {
    if (!restaurantId) {
      showSyncStatus("No hay un restaurante activo para sincronizar.");
      return;
    }

    if (menu.length === 0) {
      showSyncStatus("Agrega al menos un platillo antes de sincronizar.");
      return;
    }

    setSyncingMenu(true);
    setMenuSyncStatus(
      `Enviando ${menu.length} platillos a AureusERP...`
    );

    try {
      const batch = await syncMenuBatch({
        restaurantId,
        restaurantName: restaurantConfig?.name,
        items: menu,
        action: "upsert",
      });

      let synced = 0;
      let failed = 0;
      let firstError = "";

      for (const result of batch.results) {
        if (!result.ok) {
          failed += 1;
          firstError = firstError || result.error || "error desconocido";
          continue;
        }

        synced += 1;
        const item = menu.find((entry) => entry.id === result.itemId);
        if (!item) continue;

        const updates: Partial<Omit<MenuItem, "id">> = {};
        const numericId = Number(result.productId);
        if (Number.isFinite(numericId) && numericId > 0) {
          updates.aureusProductId = numericId;
        }
        if (result.sku) updates.sku = result.sku;
        if (Object.keys(updates).length > 0) {
          await updateMenuItem(item.id, updates);
        }
      }

      if (batch.warning) {
        showSyncStatus(
          `${batch.queued} platillos en cola para AureusERP. ${batch.warning}`,
          9000
        );
        return;
      }

      showSyncStatus(
        failed === 0
          ? `Menú sincronizado con AureusERP: ${synced} platillos.`
          : `Sincronizados ${synced}; fallaron ${failed}. ${firstError}`,
        9000
      );
    } catch (err) {
      console.error("Menu bulk sync error:", err);
      showSyncStatus(
        "No se pudo completar la sincronización del menú. Intenta de nuevo.",
        9000
      );
    } finally {
      setSyncingMenu(false);
    }
  }

  // AI Import handling
  const handleFileParse = async (file: File) => {
    setImportError(null);
    setParsedItems([]);
    try {
      const text = await file.text();
      let rawItems: any[] = [];

      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(text);
        rawItems = Array.isArray(parsed) ? parsed : parsed.items || parsed.menu || [];
      } else if (file.name.endsWith(".csv")) {
        rawItems = parseCSV(text);
      } else {
        try {
          const parsed = JSON.parse(text);
          rawItems = Array.isArray(parsed) ? parsed : parsed.items || parsed.menu || [];
        } catch {
          rawItems = parseCSV(text);
        }
      }

      if (!Array.isArray(rawItems) || rawItems.length === 0) {
        throw new Error("No se encontraron platillos en el archivo o el formato es inválido.");
      }

      const validated: Array<Omit<MenuItem, "id"> & { error?: string }> = rawItems.map(
        (raw) => {
          const name = String(raw.name || raw.nombre || raw.title || raw.titulo || "").trim();
          const description = String(raw.description || raw.descripcion || raw.desc || "").trim();

          let price = parseFloat(raw.price || raw.precio || "0");
          if (isNaN(price)) price = 0;

          let category = String(raw.category || raw.categoria || "Alimentos").trim();

          let available = true;
          if (raw.available !== undefined) {
            available =
              raw.available === true ||
              String(raw.available).toLowerCase() === "true" ||
              raw.available === 1 ||
              String(raw.available) === "si" ||
              String(raw.available).toLowerCase() === "sí";
          }

          const sku = String(
            raw.sku ?? raw.SKU ?? raw.codigo ?? raw.code ?? raw.codigo_erp ?? ""
          ).trim();

          const errors: string[] = [];
          if (!name) errors.push("Falta nombre");
          if (price <= 0) errors.push("Precio inválido o <= 0");

          return {
            name,
            description,
            price,
            category,
            available,
            ...(sku ? { sku } : {}),
            error: errors.length > 0 ? errors.join(", ") : undefined,
          };
        }
      );

      setParsedItems(validated);
    } catch (err: any) {
      setImportError(err.message || "Error al leer o interpretar el archivo.");
    }
  };

  async function handleImportConfirm() {
    if (parsedItems.length === 0 || parsedItems.some((i) => i.error)) return;
    setImporting(true);
    setImportError(null);
    try {
      const cleanItems = parsedItems.map(({ error, ...item }) => item);
      const created = await importMenuItemsBatch(cleanItems);
      closeImportModal();

      if (created.length === 0) {
        showSyncStatus("No se importaron platillos.");
        return;
      }

      if (!restaurantId) {
        showSyncStatus(
          `${created.length} platillos importados. No hay restaurante para enviarlos al ERP.`
        );
        return;
      }

      const batch = await syncMenuBatch({
        restaurantId,
        restaurantName: restaurantConfig?.name,
        items: created.map(({ id, item }) => ({ id, ...item })),
        action: "upsert",
      });

      let synced = 0;
      let failed = 0;
      let firstError = "";

      for (const result of batch.results) {
        if (!result.ok) {
          failed += 1;
          firstError = firstError || result.error || "error desconocido";
          continue;
        }

        synced += 1;
        const updates: Partial<Omit<MenuItem, "id">> = {};
        const numericId = Number(result.productId);
        if (Number.isFinite(numericId) && numericId > 0) {
          updates.aureusProductId = numericId;
        }
        if (result.sku) updates.sku = result.sku;
        if (Object.keys(updates).length > 0) {
          await updateMenuItem(result.itemId, updates);
        }
      }

      if (batch.warning) {
        showSyncStatus(
          `${created.length} platillos importados; quedaron en cola para AureusERP. ${batch.warning}`,
          9000
        );
        return;
      }

      showSyncStatus(
        failed === 0
          ? `${synced} platillos importados y sincronizados con AureusERP.`
          : `${synced} importados; ${failed} no se pudieron enviar. ${firstError}`,
        9000
      );
    } catch (err: any) {
      const message =
        err.message || "Error al realizar la importación masiva.";
      setImportError(message);
      showSyncStatus(`No se pudo completar la importación: ${message}`, 9000);
    } finally {
      setImporting(false);
    }
  }

  function closeImportModal() {
    setImportModalOpen(false);
    setParsedItems([]);
    setImportError(null);
    setIsDragging(false);
  }

  function handleAddCategory() {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    if (localCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      alert("La categoría ya existe");
      return;
    }
    setLocalCategories([...localCategories, trimmed]);
    setNewCatName("");
  }

  function handleDeleteCategory(catIndex: number) {
    setLocalCategories(localCategories.filter((_, idx) => idx !== catIndex));
  }

  function startEditCategory(index: number) {
    setEditingCatIndex(index);
    setEditingCatValue(localCategories[index]);
  }

  function saveEditCategory() {
    if (editingCatIndex === null) return;
    const trimmed = editingCatValue.trim();
    if (!trimmed) return;
    const updated = [...localCategories];
    updated[editingCatIndex] = trimmed;
    setLocalCategories(updated);
    setEditingCatIndex(null);
    setEditingCatValue("");
  }

  async function handleSaveCategories() {
    setSaving(true);
    try {
      await updateRestaurantConfig({ customCategories: localCategories } as Record<string, unknown>);
      setCatModalOpen(false);
    } catch (err) {
      console.error(err);
      alert("Error al guardar categorías.");
    } finally {
      setSaving(false);
    }
  }

  if (loadingData) {
    return <LoadingState label="Cargando menú..." />;
  }

  return (
    <>
      <div className="page-header">
        <p className="text-muted">{menu.length} platillos en el menú</p>
        <div className="page-header__actions" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Button variant="outline" onClick={() => setCatModalOpen(true)}>
            Categorías
          </Button>
          <Button variant="outline" onClick={() => setImportModalOpen(true)}>
            Importar CSV/JSON
          </Button>
          <Button
            variant="outline"
            onClick={handleSyncMenuToErp}
            disabled={syncingMenu || menu.length === 0}
          >
            <Icon name="sync" size={16} />
            {syncingMenu ? "Enviando..." : "Enviar menú al ERP"}
          </Button>
          <Button variant="primary" onClick={openCreate}>
            <Icon name="plus" size={16} />
            Agregar platillo
          </Button>
        </div>
      </div>

      {menuSyncStatus && (
        <p className="text-sm text-muted menu-sync-status" role="status" aria-live="polite">
          {menuSyncStatus}
        </p>
      )}

      {menu.length === 0 ? (
        <EmptyState
          icon={<Icon name="menu" size={28} />}
          title="Tu menú está vacío"
          description="Agrega tu primer platillo o importa un archivo CSV/JSON."
          action={
            <Button variant="primary" onClick={openCreate}>
              Agregar platillo
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile cards */}
          <div className="menu-admin-cards">
            {menu.map((item) => (
              <div key={item.id} className="menu-admin-card">
                <div className="menu-admin-card__header">
                  <div>
                    <strong>{item.name}</strong>
                    <div className="text-sm text-muted">{item.description}</div>
                  </div>
                  <button
                    type="button"
                    className={`toggle ${item.available ? "toggle--on" : ""}`}
                    onClick={() => toggleAvailability(item)}
                    role="switch"
                    aria-checked={item.available}
                    aria-label={`Disponibilidad de ${item.name}`}
                  >
                    <span className="toggle__knob" />
                  </button>
                </div>
                <div className="text-sm" style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                  <span><strong>{formatCurrency(item.price)}</strong></span>
                  <span className="badge badge--neutral" style={{ textTransform: "none" }}>{item.category}</span>
                </div>
                <div className="menu-admin-card__actions">
                  <Button variant="outline" size="sm" onClick={() => openEdit(item)}>Editar</Button>
                  <Button variant="danger" size="sm" onClick={() => openDeleteConfirm(item)}>Eliminar</Button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="menu-admin-table card card-table-wrapper" style={{ padding: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Platillo</th>
                  <th>Categoría</th>
                  <th>Precio</th>
                  <th>Disponible</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {menu.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      <div className="text-sm text-muted">{item.description}</div>
                    </td>
                    <td>{item.category}</td>
                    <td>{formatCurrency(item.price)}</td>
                    <td>
                      <button
                        type="button"
                        className={`toggle ${item.available ? "toggle--on" : ""}`}
                        onClick={() => toggleAvailability(item)}
                        role="switch"
                        aria-checked={item.available}
                        aria-label={`Disponibilidad de ${item.name}`}
                      >
                        <span className="toggle__knob" />
                      </button>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <Button variant="outline" size="sm" onClick={() => openEdit(item)}>Editar</Button>
                        <Button variant="danger" size="sm" onClick={() => openDeleteConfirm(item)}>Eliminar</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Editar platillo" : "Nuevo platillo"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={handleSave} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div className="form-group">
            <label className="form-label" htmlFor="menu-name">Nombre</label>
            <input id="menu-name" className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ej. Tacos al Pastor" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="menu-description">Descripción</label>
            <textarea id="menu-description" className="form-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ingredientes y porciones..." />
          </div>
          <div className="form-row form-row--2">
            <div className="form-group">
              <label className="form-label" htmlFor="menu-price">Precio (MXN)</label>
              <input id="menu-price" type="number" className="form-input" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="menu-category">Categoría</label>
              <select id="menu-category" className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categoriesList.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="menu-sku">SKU en AureusERP (opcional)</label>
            <input
              id="menu-sku"
              type="text"
              className="form-input"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="ej. PLAT-001 (se sincroniza automáticamente)"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Gestionar categorías"
        footer={
          <>
            <Button variant="outline" onClick={() => setCatModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={handleSaveCategories} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input className="form-input" style={{ flex: 1 }} placeholder="Nueva categoría (ej. Entradas)" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
            <Button variant="outline" onClick={handleAddCategory}>+ Crear</Button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {localCategories.length === 0 ? (
              <p className="text-sm text-muted">No hay categorías.</p>
            ) : (
              localCategories.map((cat, idx) => (
                <div key={cat + idx} style={{ display: "flex", gap: "0.5rem", alignItems: "center", padding: "0.75rem", border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)", background: "var(--color-bg)" }}>
                  {editingCatIndex === idx ? (
                    <>
                      <input className="form-input" style={{ flex: 1 }} value={editingCatValue} onChange={(e) => setEditingCatValue(e.target.value)} />
                      <Button variant="primary" size="sm" onClick={saveEditCategory}>OK</Button>
                    </>
                  ) : (
                    <>
                      <span style={{ flex: 1, fontWeight: 600 }}>{cat}</span>
                      <Button variant="outline" size="sm" onClick={() => startEditCategory(idx)}>Editar</Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteCategory(idx)} style={{ color: "var(--color-danger)" }}>Eliminar</Button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Eliminar platillo"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button variant="danger" onClick={handleDeleteConfirm} disabled={saving}>{saving ? "Eliminando..." : "Sí, eliminar"}</Button>
          </>
        }
      >
        <p>¿Eliminar <strong>{deletingItem?.name}</strong>? Esta acción no se puede deshacer.</p>
      </Modal>

      <Modal
        open={importModalOpen}
        onClose={closeImportModal}
        title="Importar menú"
        footer={
          <>
            <Button variant="outline" onClick={closeImportModal} disabled={importing}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleImportConfirm}
              disabled={importing || parsedItems.length === 0 || parsedItems.some((i) => i.error)}
            >
              {importing
                ? "Importando..."
                : `Confirmar Importación (${parsedItems.length} platillos)`}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <p className="text-sm text-muted">
            Sube el archivo <strong>CSV</strong> o <strong>JSON</strong> generado por la IA a partir del menú físico.
            El archivo debe incluir las columnas: <code>name</code>, <code>description</code>,{" "}
            <code>price</code>, <code>category</code> y <code>available</code>.{" "}
            Opcionalmente <code>sku</code> para enlazar el producto con
            AureusERP.
          </p>

          <div
            className={`import-dropzone ${isDragging ? "import-dropzone--active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFileParse(file);
            }}
            onClick={() => document.getElementById("import-file-input")?.click()}
          >
            <div className="import-dropzone__icon" aria-hidden="true">
              <Icon name="upload" size={24} />
            </div>
            <div className="import-dropzone__title">Arrastra y suelta tu archivo aquí</div>
            <div className="import-dropzone__subtitle">
              o haz clic para explorar en tu equipo (.csv, .json)
            </div>
            <input
              id="import-file-input"
              type="file"
              accept=".csv,.json"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileParse(file);
              }}
            />
          </div>

          {importError && (
            <div
              className="badge badge--danger"
              style={{ padding: "0.5rem 1.25rem", borderRadius: "8px", textTransform: "none", width: "100%" }}
            >
              <Icon name="alert" size={16} />
              {importError}
            </div>
          )}

          {parsedItems.length > 0 && (
            <div className="import-preview-container">
              <div className="import-preview-header">
                <span>Platillos detectados ({parsedItems.length})</span>
                {parsedItems.some((i) => i.error) && (
                  <span style={{ color: "var(--color-danger)", fontSize: "0.75rem" }}>
                    Corrija las filas con error
                  </span>
                )}
              </div>
              <div className="import-preview-table-wrapper">
                <table className="import-preview-table">
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Categoría</th>
                      <th>Precio</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedItems.map((item, index) => (
                      <tr key={index}>
                        <td>
                          <strong>
                            {item.name || <span style={{ color: "red" }}>[Vacío]</span>}
                          </strong>
                          <div className="text-sm text-muted">{item.description}</div>
                        </td>
                        <td>{item.category}</td>
                        <td>{formatCurrency(item.price)}</td>
                        <td>
                          {item.error ? (
                            <span
                              className="import-preview-badge import-preview-badge--error"
                              title={item.error}
                            >
                              Error
                            </span>
                          ) : (
                            <span className="import-preview-badge import-preview-badge--valido">
                              Listo
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}