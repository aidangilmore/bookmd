import { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

function isSessionExpiredError(_error: unknown): boolean {
  // The session-expired interceptor sets this key before dispatching the event.
  // If it's set, the global redirect flow handles the message — skip the toast.
  try {
    return sessionStorage.getItem("bookmd_session_expired") === "true";
  } catch {
    return false;
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      onError: (error) => {
        // 401 → handled globally by the session-expired flow; don't double-toast
        if (isSessionExpiredError(error)) return;

        const message =
          error instanceof Error
            ? error.message
            : "An unexpected error occurred.";
        console.error("Mutation error:", message);
        toast.error(message);
      },
    },
  },
});
