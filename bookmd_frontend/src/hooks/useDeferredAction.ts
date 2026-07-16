"use client";

import { useCallback, useContext } from "react";
import { UndoToastContext } from "./useUndoToast";

/**
 * Wraps a deferred API action and automatically shows the undo toast
 * when a 202 response with a deferred event is received.
 */
export function useDeferredAction() {
  const ctx = useContext(UndoToastContext);
  if (!ctx) {
    throw new Error(
      "useDeferredAction must be used within an UndoToastProvider",
    );
  }
  const { showToast } = ctx;

  const wrapDeferred = useCallback(
    <T extends { appointment_id: string; undo_window_expires_at_ns: number }>(
      mutationFn: () => Promise<T>,
      actionDescription: string,
    ): Promise<T> => {
      return mutationFn().then((result) => {
        showToast({
          appointmentId: result.appointment_id,
          actionDescription,
          undoWindowExpiresAtNs: result.undo_window_expires_at_ns,
        });
        return result;
      });
    },
    [showToast],
  );

  return { wrapDeferred };
}
