"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Temporal } from "temporal-polyfill";
import { useCreateAppointment } from "@/hooks/useAppointments";
import { useDeferredAction } from "@/hooks/useDeferredAction";
import { useTimeZone } from "@/hooks/useTimeZone";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DurationSelect } from "@/components/ui/DurationSelect";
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
  defaultStartDateTime,
} from "@/lib/temporal-utils";

interface BookAppointmentFormProps {
  providerId: string;
  minDurationS: number;
  maxDurationS: number;
  onCancel?: () => void;
}

export function BookAppointmentForm({
  providerId,
  minDurationS,
  maxDurationS,
  onCancel,
}: BookAppointmentFormProps) {
  const router = useRouter();
  const timezone = useTimeZone();
  const now = Temporal.Now.zonedDateTimeISO(timezone);
  const { time: defaultTime, date: defaultDate } = defaultStartDateTime(now);

  const [dateStr, setDateStr] = useState(defaultDate);
  const [timeStr, setTimeStr] = useState(defaultTime);
  const [durationMin, setDurationMin] = useState(
    Math.max(30, Math.ceil(minDurationS / 60)),
  );

  const createMutation = useCreateAppointment(providerId);
  const { wrapDeferred } = useDeferredAction();

  const startEpochSeconds = useMemo(() => {
    try {
      const plainDate = Temporal.PlainDate.from(dateStr);
      const [h, m] = timeStr.split(":").map(Number);
      const zdt = plainDate.toZonedDateTime({
        timeZone: timezone,
        plainTime: { hour: h ?? 9, minute: m ?? 0 },
      });
      return epochNsToSeconds(zdt.epochNanoseconds);
    } catch {
      return 0;
    }
  }, [dateStr, timeStr, timezone]);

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
      router.push("/patient");
    } catch {
      // TanStack Query handles the error
    }
  };

  const minDate = now.toPlainDate().toString();

  return (
    <div className="rounded-lg border bg-white dark:bg-gray-950 p-6 shadow-sm dark:shadow-none">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        Book Appointment
      </h3>

      <div className="mt-4 space-y-4">
        <FieldRoot>
          <FieldLabel>Date</FieldLabel>
          <Input
            type="date"
            value={dateStr}
            min={minDate}
            onChange={(e) => setDateStr(e.target.value)}
            className="mt-1"
          />
        </FieldRoot>

        <FieldRoot>
          <FieldLabel>Start Time</FieldLabel>
          <Input
            type="time"
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
            className="mt-1"
          />
          <FieldDescription>{timezone}</FieldDescription>
        </FieldRoot>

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
        {createMutation.isError && (
          <Alert variant="error">
            {(createMutation.error as Error)?.message ||
              "Failed to book appointment. Please try a different time."}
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
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
