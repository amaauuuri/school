"use client";

import { DashboardShell } from "@/components/layout/DashboardLayout";
import { AttendanceView } from "@/components/asistencia/AttendanceView";

export default function AttendancePage() {
  return (
    <DashboardShell title="Asistencia y turnos">
      <AttendanceView />
    </DashboardShell>
  );
}
