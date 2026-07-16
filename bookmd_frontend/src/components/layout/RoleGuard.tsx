"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Spinner } from "@/components/ui/Spinner";

interface RoleGuardProps {
  userRole: "PATIENT" | "PROVIDER";
  children: React.ReactNode;
}

export function RoleGuard({ userRole, children }: RoleGuardProps) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace("/login");
      return;
    }
    if (user && user.user_type !== userRole) {
      router.replace("/dashboard");
    }
  }, [isAuthenticated, user, userRole, router, isLoading]);

  if (isLoading || !isAuthenticated || !user || user.user_type !== userRole) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Verifying access" />
      </div>
    );
  }

  return <>{children}</>;
}
