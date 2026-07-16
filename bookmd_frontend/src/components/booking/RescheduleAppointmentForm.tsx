"use client";

import { useState, useEffect } from "react";
import { useRescheduleAppointment } from "@/hooks/useAppointments";
import { useDeferredAction } from "@/hooks/useDeferredAction";
import { Temporal } from "temporal-polyfill";
import { useTimeZone } from "@/hooks/useTimeZone";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Root as DialogRoot,
  Trigger as DialogTrigger,
  Popup as DialogPopup,
  Backdrop as DialogBackdrop,
  Title as DialogTitle,
  Description as DialogDescription,
  Close as DialogClose,
} from "@/components/ui/Dialog";
import { Dialog } from "@base-ui/react/dialog";
import {
  Root as NumberFieldRoot,
  Input as NumberFieldInput,
} from "@/components/ui/NumberField";
import {
  Root as FieldRoot,
  Label as FieldLabel,
  Description as FieldDescription,
} from "@/components/ui/Field";
import {
  computeEndEpochSeconds,
  epochNsToSeconds,
  formatDuration,
  defaultStartDateTime,
} from "@/lib/temporal-utils";
import { DateTimeDisplay } from "@/components/ui/DateTimeDisplay";

interface RescheduleAppointmentFormProps {
  appointmentId: string;
  currentStartS: number;
  currentEndS: number;
  minDurationS: number;
  maxDurationS: number;
  onRescheduled?: () => void;
  onCancel?: () => void;
}

export function RescheduleAppointmentForm({
  appointmentId,
  currentStartS,
  currentEndS,
  minDurationS,
  maxDurationS,
  onRescheduled,
  onCancel,
}: RescheduleAppointmentFormProps) {
  const timezone = useTimeZone();
  const now = Temporal.Now.zonedDateTimeISO(timezone);
  const { time: defaultTime, date: defaultDate } = defaultStartDateTime(now);

  const [open, setOpen] = useState(false);
  const [dateStr, setDateStr] = useState(defaultDate);
  const [startTime, setStartTime] = useState(defaultTime);
  const [durationMin, setDurationMin] = useState(Math.ceil(minDurationS / 60));
  const [minDate, setMinDate] = useState(defaultDate);

  // Keep minDate current across midnight
  useEffect(() => {
    const tick = () =>
      setMinDate(
        Temporal.Now.zonedDateTimeISO(timezone).toPlainDate().toString(),
      );
    const interval = setInterval(tick, 60_000);
    return () => clearInterval(interval);
  }, [timezone]);

  const rescheduleMutation = useRescheduleAppointment(appointmentId);
  const { wrapDeferred } = useDeferredAction();

  const handleReschedule = async () => {
    const [year, month, day] = dateStr.split("-").map(Number);
    const [hour, minute] = startTime.split(":").map(Number);
    if (!year || !month || !day || hour === undefined || minute === undefined) {
      return;
    }

    const plainDate = new Temporal.PlainDate(year, month, day);
    const plainTime = new Temporal.PlainTime(hour, minute);
    const plainDT = new Temporal.PlainDateTime(
      plainDate.year,
      plainDate.month,
      plainDate.day,
      plainTime.hour,
      plainTime.minute,
    );
    const zdt = plainDT.toZonedDateTime(timezone);
    const startS = epochNsToSeconds(zdt.epochNanoseconds);
    const endS = computeEndEpochSeconds(startS, durationMin);

    try {
      await wrapDeferred(
        () =>
          rescheduleMutation.mutateAsync({
            start_date_time_s: startS,
            end_date_time_s: endS,
          }),
        "Appointment rescheduled",
      );
      setOpen(false);
      onRescheduled?.();
    } catch {
      // Error handled by TanStack Query
    }
  };

  return (
    <DialogRoot open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary">Reschedule</Button>} />

      <Dialog.Portal>
        <DialogBackdrop />
        <DialogPopup>
          <DialogTitle>Reschedule Appointment</DialogTitle>
          <DialogDescription>
            Current:{" "}
            <DateTimeDisplay epochSeconds={currentStartS} format="full" /> –{" "}
            <DateTimeDisplay epochSeconds={currentEndS} format="time-only" />
          </DialogDescription>

          <div className="mt-4 space-y-3">
            <FieldRoot>
              <FieldLabel>New Date</FieldLabel>
              <Input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="mt-1"
                min={minDate}
              />
            </FieldRoot>

            <FieldRoot>
              <FieldLabel>New Start Time</FieldLabel>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1"
              />
              <FieldDescription>{timezone}</FieldDescription>
            </FieldRoot>

            <FieldRoot>
              <FieldLabel>Duration (minutes)</FieldLabel>
              <NumberFieldRoot
                value={durationMin}
                onValueChange={(val) =>
                  setDurationMin(val ?? Math.ceil(minDurationS / 60))
                }
                min={Math.ceil(minDurationS / 60)}
                max={Math.floor(maxDurationS / 60)}
              >
                <NumberFieldInput className="mt-1" />
              </NumberFieldRoot>
              <FieldDescription>
                {formatDuration(minDurationS)} – {formatDuration(maxDurationS)}
              </FieldDescription>
            </FieldRoot>
          </div>

          <div className="mt-4 flex gap-3">
            <Button
              variant="primary"
              onClick={handleReschedule}
              disabled={rescheduleMutation.isPending || !dateStr || !startTime}
              aria-busy={rescheduleMutation.isPending}
            >
              {rescheduleMutation.isPending ? "Rescheduling…" : "Reschedule"}
            </Button>
            <DialogClose
              render={
                <Button variant="secondary" onClick={() => onCancel?.()}>
                  Cancel
                </Button>
              }
            />
          </div>
        </DialogPopup>
      </Dialog.Portal>
    </DialogRoot>
  );
}
