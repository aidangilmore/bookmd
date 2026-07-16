"use client";

import { RoleGuard } from "@/components/layout/RoleGuard";
import { NavShell } from "@/components/layout/NavShell";

export default function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard userRole="PATIENT">
      <NavShell>{children}</NavShell>
    </RoleGuard>
  );
}
