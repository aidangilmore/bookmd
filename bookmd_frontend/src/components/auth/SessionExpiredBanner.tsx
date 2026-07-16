"use client";

import { useState } from "react";
import { SESSION_EXPIRED_KEY } from "@/lib/client-init";

export function SessionExpiredBanner() {
  const [visible] = useState(() => {
    try {
      if (sessionStorage.getItem(SESSION_EXPIRED_KEY) === "true") {
        sessionStorage.removeItem(SESSION_EXPIRED_KEY);
        return true;
      }
    } catch {
      // sessionStorage unavailable
    }
    return false;
  });

  if (!visible) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="mb-6 w-full max-w-md rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800"
    >
      Your session has expired. Please log in again.
    </div>
  );
}
