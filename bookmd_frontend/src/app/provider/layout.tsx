"use client";

import { RoleGuard } from "@/components/layout/RoleGuard";
import { NavShell } from "@/components/layout/NavShell";

export default function ProviderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard userRole="PROVIDER">
      <NavShell>{children}</NavShell>
    </RoleGuard>
  );
}
