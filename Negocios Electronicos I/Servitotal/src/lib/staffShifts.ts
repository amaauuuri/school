import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import { buildAttendanceEvent, buildShiftEvent } from "./integrations/aureus/events";
import {
  enqueueOutbox,
  flushOutboxInBackground,
} from "./integrations/outboxClient";
import type { EmployeePosition } from "./integrations/aureus/types";
import type { StaffShift } from "./types";

export function todayShiftId(staffUid: string, date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${staffUid}_${year}-${month}-${day}`;
}

function hoursBetween(startedAt: string, endedAt: string): number {
  const start = new Date(startedAt).getTime();
  const end = new Date(endedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.round(((end - start) / 3_600_000) * 100) / 100;
}

export async function getTodayShift(
  staffUid: string
): Promise<StaffShift | null> {
  const snapshot = await getDoc(doc(db, "staff_shifts", todayShiftId(staffUid)));
  if (!snapshot.exists()) return null;
  return { id: snapshot.id, ...(snapshot.data() as Omit<StaffShift, "id">) };
}

export function subscribeTodayShift(
  staffUid: string,
  callback: (shift: StaffShift | null) => void
): Unsubscribe {
  const ref = doc(db, "staff_shifts", todayShiftId(staffUid));
  return onSnapshot(ref, (snapshot) => {
    if (!snapshot.exists()) {
      callback(null);
      return;
    }
    callback({
      id: snapshot.id,
      ...(snapshot.data() as Omit<StaffShift, "id">),
    });
  });
}

export interface ClockParams {
  restaurantId: string;
  staffUid: string;
  staffName: string;
  branchId?: string;
  position?: EmployeePosition;
}

export async function clockInShift(params: ClockParams): Promise<StaffShift> {
  const shiftId = todayShiftId(params.staffUid);
  const ref = doc(db, "staff_shifts", shiftId);
  const existing = await getTodayShift(params.staffUid);

  if (existing && existing.status === "open") return existing;
  if (existing && existing.status === "closed") {
    throw new Error("Ya registraste y cerraste tu turno el día de hoy.");
  }

  const now = new Date().toISOString();
  const shift: StaffShift = {
    id: shiftId,
    restaurantId: params.restaurantId,
    staffUid: params.staffUid,
    staffName: params.staffName,
    branchId: params.branchId?.trim() || "main",
    ...(params.position ? { position: params.position } : {}),
    startedAt: now,
    status: "open",
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(ref, shift);
  await enqueueOutbox(buildAttendanceEvent({ shift, type: "in", occurredAt: now }));
  await enqueueOutbox(buildShiftEvent(shift));
  flushOutboxInBackground(params.restaurantId);

  return shift;
}

export async function clockOutShift(params: ClockParams): Promise<StaffShift> {
  const shift = await getTodayShift(params.staffUid);
  if (!shift) {
    throw new Error("No hay un turno abierto para cerrar.");
  }
  if (shift.status === "closed") {
    throw new Error("El turno de hoy ya está cerrado.");
  }

  const endedAt = new Date().toISOString();
  const hours = hoursBetween(shift.startedAt, endedAt);
  const ref = doc(db, "staff_shifts", shift.id);

  await updateDoc(ref, {
    endedAt,
    hours,
    status: "closed",
    updatedAt: endedAt,
  });

  const closed: StaffShift = {
    ...shift,
    endedAt,
    hours,
    status: "closed",
    updatedAt: endedAt,
  };

  await enqueueOutbox(
    buildAttendanceEvent({ shift: closed, type: "out", occurredAt: endedAt })
  );
  await enqueueOutbox(buildShiftEvent(closed));
  flushOutboxInBackground(closed.restaurantId);

  return closed;
}
