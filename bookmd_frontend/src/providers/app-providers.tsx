"use client";

import "@/lib/client-init";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider } from "@/providers/auth-context";
import { queryClient } from "@/lib/query-client";
import { UndoToast } from "@/components/ui/UndoToast";
import { UndoToastContext, useUndoToastManager } from "@/hooks/useUndoToast";

function UndoToastProvider({ children }: { children: React.ReactNode }) {
  const manager = useUndoToastManager();
  return (
    <UndoToastContext.Provider value={manager}>
      {children}
    </UndoToastContext.Provider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <UndoToastProvider>
          {children}
          <UndoToast />
          <Toaster position="top-right" richColors closeButton />
        </UndoToastProvider>
      </QueryClientProvider>
    </AuthProvider>
  );
}
