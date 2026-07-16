"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Spinner } from "@/components/ui/Spinner";

export default function LogoutPage() {
  const router = useRouter();
  const { logout } = useAuth();

  useEffect(() => {
    logout().then(() => router.replace("/login"));
  }, [logout, router]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <Spinner label="Logging out" />
    </div>
  );
}
