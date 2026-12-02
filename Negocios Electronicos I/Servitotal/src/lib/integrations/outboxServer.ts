import {
  FieldValue,
  type DocumentSnapshot,
  type Firestore,
} from "firebase-admin/firestore";
import { readAureusConfig } from "./aureus/config";
import {
  AureusConfigError,
  AureusHttpError,
  AureusNetworkError,
} from "./aureus/client";
import type {
  OutboxEvent,
  OutboxProcessResult,
  OutboxProcessSummary,
  SaleCompletedPayload,
} from "./aureus/types";
import { dispatchEvent } from "./dispatcher";
import { getAdminDb, isFirebaseAdminConfigured } from "./firebaseAdmin";

const DUE_STATUSES = ["pending", "retry"] as const;
const OUTBOX_COLLECTION = "integration_outbox";

function nowIso(): string {
  return new Date().toISOString();
}

function isSaleEventType(type: string): boolean {
  return (
    type === "sale.completed" ||
    type === "sale.created" ||
    type === "sale.upsert"
  );
}

function isRetryable(err: unknown): boolean {
  if (err instanceof AureusNetworkError) return true;
  if (err instanceof AureusHttpError) return err.retryable;
  if (err instanceof AureusConfigError) return false;
  return false;
}

function backoffMs(attempts: number): number {
  const base = 2000;
  const cap = 15 * 60 * 1000;
  const exponential = Math.min(cap, base * 2 ** Math.max(0, attempts - 1));
  return Math.round(exponential + Math.random() * 750);
}

async function recoverStaleLeases(db: Firestore): Promise<number> {
  const leaseMs = Number(process.env.OUTBOX_LEASE_MS) || 120000;
  const cutoff = Date.now() - leaseMs;
  const snapshot = await db
    .collection(OUTBOX_COLLECTION)
    .where("status", "==", "processing")
    .limit(100)
    .get();

  const batch = db.batch();
  let recovered = 0;

  snapshot.docs.forEach((doc) => {
    const data = doc.data() as OutboxEvent;
    const lockedAt = new Date(data.lockedAt ?? data.updatedAt ?? 0).getTime();
    if (Number.isFinite(lockedAt) && lockedAt < cutoff) {
      recovered += 1;
      batch.update(doc.ref, {
        status: "retry",
        availableAt: nowIso(),
        lastError: "Lease de procesamiento expirado; se reencola.",
        updatedAt: nowIso(),
      });
    }
  });

  if (recovered > 0) {
    await batch.commit();
  }

  return recovered;
}

async function findDueEvents(
  db: Firestore,
  restaurantId: string | undefined,
  limit: number,
  eventIds?: string[]
): Promise<DocumentSnapshot[]> {
  const collection = db.collection(OUTBOX_COLLECTION);
  const byId = new Map<string, DocumentSnapshot>();

  if (eventIds && eventIds.length > 0) {
    const ids = Array.from(new Set(eventIds.filter(Boolean))).slice(0, 200);
    const snapshots = await Promise.all(
      ids.map((id) => collection.doc(id).get())
    );
    snapshots.forEach((doc) => {
      if (doc.exists) byId.set(doc.id, doc);
    });
  } else {
    for (const status of DUE_STATUSES) {
      let query = collection.where("status", "==", status);
      if (restaurantId) {
        query = query.where("restaurantId", "==", restaurantId);
      }

      const snapshot = await query.limit(Math.max(limit * 5, 50)).get();
      snapshot.docs.forEach((doc) => byId.set(doc.id, doc));
    }
  }

  const now = Date.now();
  return Array.from(byId.values())
    .filter((doc) => {
      const data = doc.data() as OutboxEvent;
      if (
        !DUE_STATUSES.includes(
          data.status as (typeof DUE_STATUSES)[number]
        )
      ) {
        return false;
      }
      if (restaurantId && data.restaurantId !== restaurantId) return false;
      const availableAt = new Date(data.availableAt).getTime();
      return !Number.isFinite(availableAt) || availableAt <= now;
    })
    .sort((a, b) => {
      const left = String((a.data() as OutboxEvent).createdAt ?? "");
      const right = String((b.data() as OutboxEvent).createdAt ?? "");
      return left.localeCompare(right);
    })
    .slice(0, limit);
}

async function claimEvent(
  db: Firestore,
  eventId: string,
  workerId: string
): Promise<OutboxEvent | null> {
  const ref = db.collection(OUTBOX_COLLECTION).doc(eventId);

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return null;

    const data = snapshot.data() as OutboxEvent;
    if (!DUE_STATUSES.includes(data.status as (typeof DUE_STATUSES)[number])) {
      return null;
    }

    const availableAt = new Date(data.availableAt).getTime();
    if (Number.isFinite(availableAt) && availableAt > Date.now()) {
      return null;
    }

    const attempts = (Number(data.attempts) || 0) + 1;
    const lockedAt = nowIso();

    tx.update(ref, {
      status: "processing",
      attempts,
      lockedAt,
      lockedBy: workerId,
      updatedAt: lockedAt,
    });

    return {
      ...data,
      status: "processing",
      attempts,
      lockedAt,
      lockedBy: workerId,
      updatedAt: lockedAt,
    };
  });
}

async function reflectSaleResult(
  db: Firestore,
  event: OutboxEvent,
  status: "synced" | "dead" | "failed",
  result?: unknown,
  error?: string
): Promise<void> {
  if (!isSaleEventType(event.type)) return;

  const payload = event.payload as SaleCompletedPayload;
  if (!payload?.externalId) return;

  const saleResult =
    result && typeof result === "object"
      ? (result as Record<string, unknown>)
      : null;
  const orderId = saleResult?.orderId ?? saleResult?.order_id;
  const invoiceId = saleResult?.invoiceId ?? saleResult?.invoice_id;
  const invoiceNumber =
    saleResult?.invoiceNumber ?? saleResult?.invoice_number;

  await db
    .collection("orders_global")
    .doc(payload.externalId)
    .set(
      {
        aureusSync: {
          status,
          eventId: event.id,
          syncedAt: nowIso(),
          ...(orderId !== undefined ? { orderId } : {}),
          ...(invoiceId !== undefined ? { invoiceId } : {}),
          ...(invoiceNumber !== undefined ? { invoiceNumber } : {}),
          ...(error ? { error } : {}),
        },
      },
      { merge: true }
    );
}

export interface ProcessOutboxOptions {
  restaurantId?: string;
  eventIds?: string[];
  limit?: number;
  workerId?: string;
}

export async function processOutbox(
  options: ProcessOutboxOptions = {}
): Promise<OutboxProcessSummary> {
  const cfg = readAureusConfig();
  const adminConfigured = isFirebaseAdminConfigured();
  const db = adminConfigured ? getAdminDb() : null;

  const missing = [...cfg.missing];
  if (!cfg.enabled) missing.push("AUREUS_SYNC_ENABLED=true");
  if (!adminConfigured || !db) missing.push("FIREBASE_ADMIN_CREDENTIALS");

  if (!cfg.configured || !db) {
    return {
      disabled: true,
      missing,
      processed: 0,
      succeeded: 0,
      retried: 0,
      dead: 0,
      skipped: 0,
      results: [],
    };
  }

  const limit = Math.min(Math.max(Number(options.limit) || 25, 1), 200);
  const workerId =
    options.workerId ??
    `${process.env.HOSTNAME ?? "node"}-${Math.random().toString(36).slice(2, 7)}`;

  await recoverStaleLeases(db);

  const due = await findDueEvents(
    db,
    options.restaurantId,
    limit,
    options.eventIds
  );
  const summary: OutboxProcessSummary = {
    processed: 0,
    succeeded: 0,
    retried: 0,
    dead: 0,
    skipped: 0,
    results: [],
  };

  for (const candidate of due) {
    const event = await claimEvent(db, candidate.id, workerId);
    if (!event) continue;

    summary.processed += 1;
    const ref = db.collection(OUTBOX_COLLECTION).doc(event.id);

    try {
      const outcome = await dispatchEvent(event);
      const processedAt = nowIso();

      await ref.update({
        status: "done",
        result: outcome.result ?? null,
        processedAt,
        updatedAt: processedAt,
        lastError: FieldValue.delete(),
        lockedAt: FieldValue.delete(),
        lockedBy: FieldValue.delete(),
      });

      if (isSaleEventType(event.type) && !outcome.skipped) {
        await reflectSaleResult(db, event, "synced", outcome.result).catch(
          () => undefined
        );
      }

      if (outcome.skipped) {
        summary.skipped += 1;
      } else {
        summary.succeeded += 1;
      }

      const result: OutboxProcessResult = {
        eventId: event.id,
        type: event.type,
        ok: true,
        ...(outcome.skipped ? { skipped: true } : {}),
        ...(outcome.duplicate ? { duplicate: true } : {}),
        ...(outcome.result !== undefined ? { result: outcome.result } : {}),
      };
      summary.results.push(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const retryable = isRetryable(err);
      const attempts = Number(event.attempts) || 1;
      const maxAttempts = Number(event.maxAttempts) || 6;
      const updatedAt = nowIso();

      if (retryable && attempts < maxAttempts) {
        const availableAt = new Date(
          Date.now() + backoffMs(attempts)
        ).toISOString();

        await ref.update({
          status: "retry",
          availableAt,
          lastError: message,
          updatedAt,
          lockedAt: FieldValue.delete(),
          lockedBy: FieldValue.delete(),
        });

        summary.retried += 1;
      } else {
        await ref.update({
          status: "dead",
          lastError: message,
          processedAt: updatedAt,
          updatedAt,
          lockedAt: FieldValue.delete(),
          lockedBy: FieldValue.delete(),
        });

        summary.dead += 1;
        if (isSaleEventType(event.type)) {
          await reflectSaleResult(db, event, "dead", undefined, message).catch(
            () => undefined
          );
        }
      }

      summary.results.push({
        eventId: event.id,
        type: event.type,
        ok: false,
        error: message,
      });
    }
  }

  return summary;
}

export async function requeueDeadEvents(
  restaurantId: string,
  limit = 50
): Promise<number> {
  if (!isFirebaseAdminConfigured()) return 0;
  const db = getAdminDb();
  if (!db) return 0;

  const query = db
    .collection(OUTBOX_COLLECTION)
    .where("status", "==", "dead")
    .where("restaurantId", "==", restaurantId)
    .limit(Math.min(Math.max(limit, 1), 200));
  const snapshot = await query.get();
  if (snapshot.empty) return 0;

  const batch = db.batch();
  const now = nowIso();
  snapshot.docs.forEach((doc) => {
    batch.update(doc.ref, {
      status: "pending",
      attempts: 0,
      availableAt: now,
      updatedAt: now,
      lastError: FieldValue.delete(),
      lockedAt: FieldValue.delete(),
      lockedBy: FieldValue.delete(),
      processedAt: FieldValue.delete(),
    });
  });
  await batch.commit();

  return snapshot.size;
}

export async function enqueueEventServer(event: OutboxEvent): Promise<void> {
  if (!isFirebaseAdminConfigured()) {
    throw new Error("Firebase Admin no está configurado en el servidor.");
  }

  const db = getAdminDb();
  if (!db) {
    throw new Error("No se pudo abrir Firestore Admin.");
  }

  const ref = db.collection(OUTBOX_COLLECTION).doc(event.id);
  const existing = await ref.get();

  if (existing.exists) {
    const data = existing.data() as OutboxEvent;
    if (data.status === "done") {
      return;
    }
  }

  await ref.set(event);
}

export interface RecentOutboxEvent {
  id: string;
  type: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  result?: unknown;
  createdAt: string;
  updatedAt: string;
}

export async function getRecentOutboxEvents(
  restaurantId: string,
  limit = 10
): Promise<RecentOutboxEvent[] | null> {
  if (!isFirebaseAdminConfigured()) return null;

  const db = getAdminDb();
  if (!db) return null;

  const snapshot = await db
    .collection(OUTBOX_COLLECTION)
    .where("restaurantId", "==", restaurantId)
    .limit(100)
    .get();

  const statusPriority: Record<string, number> = {
    dead: 0,
    retry: 1,
    pending: 2,
    processing: 3,
    done: 4,
  };

  return snapshot.docs
    .map((doc) => doc.data() as OutboxEvent)
    .sort((a, b) => {
      const byStatus =
        (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9);
      if (byStatus !== 0) return byStatus;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, limit)
    .map((event) => ({
      id: event.id,
      type: event.type,
      status: event.status,
      attempts: event.attempts,
      maxAttempts: event.maxAttempts,
      ...(event.lastError ? { lastError: event.lastError } : {}),
      ...(event.result !== undefined ? { result: event.result } : {}),
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
    }));
}

export type OutboxCounts = Record<
  "pending" | "retry" | "processing" | "dead" | "done",
  number
>;

export async function getOutboxCounts(
  restaurantId?: string
): Promise<OutboxCounts | null> {
  if (!isFirebaseAdminConfigured()) return null;
  const db = getAdminDb();
  if (!db) return null;

  const statuses = [
    "pending",
    "retry",
    "processing",
    "dead",
    "done",
  ] as const;

  const entries = await Promise.all(
    statuses.map(async (status) => {
      let query = db.collection(OUTBOX_COLLECTION).where("status", "==", status);
      if (restaurantId) {
        query = query.where("restaurantId", "==", restaurantId);
      }
      const snapshot = await query.count().get();
      return [status, snapshot.data().count] as const;
    })
  );

  return Object.fromEntries(entries) as OutboxCounts;
}

export async function userBelongsToRestaurant(
  uid: string,
  restaurantId: string
): Promise<boolean> {
  if (uid === restaurantId) return true;
  if (!isFirebaseAdminConfigured()) return false;

  const db = getAdminDb();
  if (!db) return false;

  const snapshot = await db.collection("users").doc(uid).get();
  if (!snapshot.exists) return false;

  const data = snapshot.data() as
    | { restaurantId?: string; status?: string }
    | undefined;

  if (data?.status === "INACTIVE") return false;

  return data?.restaurantId === restaurantId;
}
