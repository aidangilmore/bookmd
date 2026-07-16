"use client";

import { createContext, useCallback, useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Temporal } from "temporal-polyfill";
import { useUndoAppointment } from "./useAppointments";

export interface UndoToastState {
  appointmentId: string;
  actionDescription: string;
  undoWindowExpiresAtNs: number;
}

export interface UndoToastContextValue {
  currentToast: UndoToastState | null;
  showToast: (state: UndoToastState) => void;
  undo: () => Promise<void>;
  dismissToast: () => void;
  isUndoing: boolean;
}

// Default no-op stubs — replaced by useUndoToastManager() in the provider tree.
const noop = () => {
  /* no-op */
};
const asyncNoop = async () => {
  /* no-op */
};

export const UndoToastContext = createContext<UndoToastContextValue>({
  currentToast: null,
  showToast: noop,
  undo: asyncNoop,
  dismissToast: noop,
  isUndoing: false,
});

export function useUndoToastManager(): UndoToastContextValue {
  const [currentToast, setCurrentToast] = useState<UndoToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const qc = useQueryClient();
  const undoMutation = useUndoAppointment();

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimer();
    setCurrentToast(null);
  }, [clearTimer]);

  const showToast = useCallback(
    (state: UndoToastState) => {
      // If a toast is already showing, dismiss it immediately
      // (the prior event was force-committed by the new action on the backend)
      clearTimer();
      setCurrentToast(state);

      // Start countdown — check every 500ms if the window has expired
      timerRef.current = setInterval(() => {
        const remainingNs =
          state.undoWindowExpiresAtNs -
          Number(Temporal.Now.instant().epochNanoseconds);
        if (remainingNs <= 0) {
          dismissToast();
          qc.invalidateQueries({ queryKey: ["appointments"] });
        }
      }, 500);
    },
    [clearTimer, dismissToast, qc],
  );

  const undo = useCallback(async () => {
    if (!currentToast) return;
    await undoMutation.mutateAsync(currentToast.appointmentId);
    dismissToast();
  }, [currentToast, undoMutation, dismissToast]);

  // Cleanup on unmount
  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  return {
    currentToast,
    showToast,
    undo,
    dismissToast,
    isUndoing: undoMutation.isPending,
  };
}
