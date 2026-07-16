"use client";

import { useState, useMemo } from "react";
import { Temporal } from "temporal-polyfill";
import { useCreateAppointment } from "@/hooks/useAppointments";
import { useDeferredAction } from "@/hooks/useDeferredAction";
import { useTimeZone } from "@/hooks/useTimeZone";
import { Button } from "@/components/ui/Button";
import { DurationSelect } from "@/components/ui/DurationSelect";
import {
  Root as DialogRoot,
  Popup as DialogPopup,
  Backdrop as DialogBackdrop,
  Title as DialogTitle,
  Close as DialogClose,
} from "@/components/ui/Dialog";
import { Dialog } from "@base-ui/react/dialog";
import {
  Root as FieldRoot,
  Label as FieldLabel,
  Description as FieldDescription,
} from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import {
  computeEndEpochSeconds,
  formatDuration,
  epochNsToSeconds,
  epochSecondsToNs,
  formatDate,
  formatTime,
} from "@/lib/temporal-utils";

interface CreateAppointmentPopupProps {
  providerId: string;
  minDurationS: number;
  maxDurationS: number;
  startZdt: Temporal.ZonedDateTime;
  endZdt: Temporal.ZonedDateTime;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CreateAppointmentPopup({
  providerId,
  minDurationS,
  maxDurationS,
  startZdt,
  endZdt,
  onClose,
  onSuccess,
}: CreateAppointmentPopupProps) {
  const timezone = useTimeZone();

  const draggedDurationMin = useMemo(() => {
    const diffSeconds =
      epochNsToSeconds(endZdt.epochNanoseconds) -
      epochNsToSeconds(startZdt.epochNanoseconds);
    return Math.max(1, Math.round(diffSeconds / 60));
  }, [startZdt, endZdt]);

  const [durationMin, setDurationMin] = useState(
    Math.max(
      Math.ceil(minDurationS / 60),
      Math.min(draggedDurationMin, Math.floor(maxDurationS / 60)),
    ),
  );

  const createMutation = useCreateAppointment(providerId);
  const { wrapDeferred } = useDeferredAction();

  const startEpochSeconds = epochNsToSeconds(startZdt.epochNanoseconds);
  const endEpochSeconds = computeEndEpochSeconds(
    startEpochSeconds,
    durationMin,
  );
  const durationS = durationMin * 60;

  const nowEpoch = epochNsToSeconds(
    Temporal.Now.zonedDateTimeISO(timezone).epochNanoseconds,
  );
  const isInFuture = startEpochSeconds > nowEpoch;
  const isValid =
    startEpochSeconds > 0 &&
    isInFuture &&
    durationS >= minDurationS &&
    durationS <= maxDurationS;

  const handleBook = async () => {
    if (!isValid) return;
    try {
      await wrapDeferred(
        () =>
          createMutation.mutateAsync({
            start_date_time_s: startEpochSeconds,
            end_date_time_s: endEpochSeconds,
          }),
        "Appointment requested",
      );
      onSuccess?.();
      onClose();
    } catch {
      // TanStack Query handles the error display
    }
  };

  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <DialogBackdrop />
        <DialogPopup>
          <DialogTitle>Book Appointment</DialogTitle>

          <div className="mt-4 space-y-3">
            {/* Date (read-only) */}
            <FieldRoot>
              <FieldLabel>Date</FieldLabel>
              <p className="mt-1 rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3 py-2 text-sm text-gray-900 dark:text-gray-100">
                {formatDate(startZdt)}
              </p>
            </FieldRoot>

            {/* Start time (read-only) */}
            <FieldRoot>
              <FieldLabel>Start Time</FieldLabel>
              <p className="mt-1 rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3 py-2 text-sm text-gray-900 dark:text-gray-100">
                {formatTime(startZdt)}
              </p>
              <FieldDescription>{timezone}</FieldDescription>
            </FieldRoot>

            {/* Duration selector */}
            <FieldRoot>
              <FieldLabel>Duration</FieldLabel>
              <DurationSelect
                value={durationMin}
                onChange={setDurationMin}
                minSeconds={minDurationS}
                maxSeconds={maxDurationS}
                className="mt-1"
              />
              <FieldDescription>
                {formatDuration(minDurationS)} – {formatDuration(maxDurationS)}
              </FieldDescription>
            </FieldRoot>

            {/* End time (auto-computed) */}
            <FieldRoot>
              <FieldLabel>End Time</FieldLabel>
              <p className="mt-1 rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3 py-2 text-sm text-gray-900 dark:text-gray-100">
                {formatTime(
                  Temporal.Instant.fromEpochNanoseconds(
                    epochSecondsToNs(endEpochSeconds),
                  ).toZonedDateTimeISO(timezone),
                )}
              </p>
            </FieldRoot>

            {/* Validation messages */}
            {startEpochSeconds > 0 && !isInFuture && (
              <Alert variant="error">Start time must be in the future.</Alert>
            )}
            {startEpochSeconds > 0 &&
              isInFuture &&
              (durationS < minDurationS || durationS > maxDurationS) && (
                <Alert variant="error">
                  Duration must be between {formatDuration(minDurationS)} and{" "}
                  {formatDuration(maxDurationS)}.
                </Alert>
              )}

            {/* API error */}
            {createMutation.isError && (
              <Alert variant="error">
                {(createMutation.error as Error)?.message ||
                  "Failed to create appointment. Please try a different time."}
              </Alert>
            )}
          </div>

          <div className="mt-6 flex gap-3">
            <Button
              variant="primary"
              onClick={handleBook}
              disabled={!isValid || createMutation.isPending}
              aria-busy={createMutation.isPending}
            >
              {createMutation.isPending ? "Booking…" : "Book Appointment"}
            </Button>
            <DialogClose render={<Button variant="secondary">Cancel</Button>} />
          </div>
        </DialogPopup>
      </Dialog.Portal>
    </DialogRoot>
  );
}
