import { aureusRequest } from "./client";
import type {
  AttendancePayload,
  AureusConfig,
  EmployeePushResponse,
  EmployeeUpsertPayload,
  ShiftPayload,
} from "./types";

export async function pushEmployeeUpsert(
  cfg: AureusConfig,
  payload: EmployeeUpsertPayload,
  idempotencyKey: string
): Promise<EmployeePushResponse> {
  return aureusRequest<EmployeePushResponse>(cfg, "/employees", {
    method: "POST",
    body: payload,
    idempotencyKey,
  });
}

export async function pushAttendance(
  cfg: AureusConfig,
  payload: AttendancePayload,
  idempotencyKey: string
): Promise<{ recorded?: boolean; duplicate?: boolean }> {
  return aureusRequest(
    cfg,
    `/employees/${encodeURIComponent(payload.employeeExternalId)}/attendance`,
    {
      method: "POST",
      body: payload,
      idempotencyKey,
    }
  );
}

export async function pushShift(
  cfg: AureusConfig,
  payload: ShiftPayload,
  idempotencyKey: string
): Promise<{ recorded?: boolean; duplicate?: boolean }> {
  return aureusRequest(
    cfg,
    `/employees/${encodeURIComponent(payload.employeeExternalId)}/shifts`,
    {
      method: "POST",
      body: payload,
      idempotencyKey,
    }
  );
}
