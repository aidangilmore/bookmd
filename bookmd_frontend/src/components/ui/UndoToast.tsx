"use client";

import { useContext, useEffect, useState, useRef } from "react";
import { Temporal } from "temporal-polyfill";
import { Progress } from "@base-ui/react/progress";
import { UndoToastContext } from "@/hooks/useUndoToast";
import { UNDO_WINDOW_SECONDS } from "@/lib/constants";

export function UndoToast() {
  const { currentToast, undo, isUndoing } = useContext(UndoToastContext);
  const [pct, setPct] = useState(0);
  const startNs = useRef(0);

  useEffect(() => {
    if (!currentToast) {
      return;
    }

    startNs.current =
      currentToast.undoWindowExpiresAtNs - UNDO_WINDOW_SECONDS * 1_000_000_000;

    const tick = () => {
      const now = Number(Temporal.Now.instant().epochNanoseconds);
      const elapsed =
        (now - startNs.current) / (UNDO_WINDOW_SECONDS * 1_000_000_000);
      setPct(Math.min(100, Math.round(elapsed * 100)));
    };

    tick();
    const interval = setInterval(tick, 100);
    return () => clearInterval(interval);
  }, [currentToast]);

  if (!currentToast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center"
    >
      <div className="pointer-events-auto mx-4 mb-4 w-full max-w-md animate-slide-up overflow-hidden rounded-lg bg-gray-900 shadow-xl">
        {/* Progress bar using Base UI Progress for proper ARIA */}
        <Progress.Root value={pct} className="h-1">
          <Progress.Track className="h-full w-full bg-gray-800">
            <Progress.Indicator
              className="h-full bg-primary-500 transition-[width] duration-300 ease-linear"
              style={{ width: `${pct}%` }}
            />
          </Progress.Track>
        </Progress.Root>

        <div className="flex items-center gap-3 px-4 py-3">
          <span className="flex-1 text-sm text-gray-200 dark:text-gray-300">
            {currentToast.actionDescription}
          </span>
          <button
            onClick={undo}
            disabled={isUndoing}
            aria-label={`Undo ${currentToast.actionDescription}`}
            aria-busy={isUndoing}
            className="flex-shrink-0 text-sm font-semibold uppercase tracking-wide text-primary-400 hover:text-primary-300 disabled:opacity-50"
          >
            {isUndoing ? "Undoing…" : "Undo"}
          </button>
        </div>
      </div>
    </div>
  );
}
