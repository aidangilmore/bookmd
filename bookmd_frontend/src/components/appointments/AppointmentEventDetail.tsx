"use client";

import { useState } from "react";
import { Temporal } from "temporal-polyfill";
import {
  useAppointment,
  useConfirmAppointment,
  useCancelAppointment,
  useRescheduleAppointment,
} from "@/hooks/useAppointments";
import { useUser } from "@/hooks/useUsers";
import { useProvider } from "@/hooks/useProviders";
import { useDeferredAction } from "@/hooks/useDeferredAction";
import { useTimeZone } from "@/hooks/useTimeZone";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  computeEndEpochSeconds,
  epochNsToSeconds,
  formatDuration,
  formatAppointmentDateTime,
  secondsToZonedDateTime,
  defaultStartDateTime,
} from "@/lib/temporal-utils";

interface AppointmentEventPopoverProps {
  appointmentId: string;
  userRole: "PATIENT" | "PROVIDER";
  onClose: () => void;
}

export function AppointmentEventPopover({
  appointmentId,
  userRole,
  onClose,
}: AppointmentEventPopoverProps) {
  const timezone = useTimeZone();
  const { data: appointment, isLoading } = useAppointment(appointmentId);
  const { data: patient } = useUser(
    userRole === "PROVIDER" ? (appointment?.patient_id ?? "") : "",
  );
  const { data: provider } = useProvider(
    userRole === "PATIENT" ? (appointment?.provider_id ?? "") : "",
  );
  const confirmMutation = useConfirmAppointment(appointmentId);
  const cancelMutation = useCancelAppointment(appointmentId);
  const rescheduleMutation = useRescheduleAppointment(appointmentId);
  const { wrapDeferred } = useDeferredAction();
  const { time: defaultTime, date: defaultDate } = defaultStartDateTime(
    Temporal.Now.zonedDateTimeISO(timezone),
  );

  const [rescheduling, setRescheduling] = useState(false);
  const [dateStr, setDateStr] = useState(defaultDate);
  const [startTime, setStartTime] = useState(defaultTime);
  const [durationMin, setDurationMin] = useState(30);

  if (isLoading) {
    return (
      <div className="w-56 p-1">
        <div
          className="h-16 animate-pulse rounded bg-gray-100"
          aria-hidden="true"
        />
      </div>
    );
  }
  if (!appointment) return null;

  const otherParty = userRole === "PROVIDER" ? patient : provider;
  const otherPartyName = otherParty
    ? `${otherParty.first_name} ${otherParty.last_name}`
    : null;
  const status = appointment.status.replace(/_/g, " ");
  const canConfirm =
    (userRole === "PROVIDER" && appointment.status === "PENDING_PROVIDER") ||
    (userRole === "PATIENT" && appointment.status === "PENDING_PATIENT");
  const canReschedule =
    userRole === "PROVIDER" && appointment.status === "PENDING_PROVIDER";
  const canCancel =
    userRole === "PATIENT" &&
    (appointment.status === "CONFIRMED" ||
      appointment.status === "PENDING_PATIENT");

  if (rescheduling) {
    const handleReschedule = async () => {
      const [y, mo, d] = dateStr.split("-").map(Number);
      const [h, min] = startTime.split(":").map(Number);
      if (!y || !mo || !d || h === undefined || min === undefined) return;
      const zdt = new Temporal.PlainDate(y, mo, d).toZonedDateTime({
        timeZone: timezone,
        plainTime: { hour: h, minute: min },
      });
      const startS = epochNsToSeconds(zdt.epochNanoseconds);
      const endS = computeEndEpochSeconds(startS, durationMin);
      await wrapDeferred(
        () =>
          rescheduleMutation.mutateAsync({
            start_date_time_s: startS,
            end_date_time_s: endS,
          }),
        "Appointment rescheduled",
      );
      onClose();
    };
    return (
      <div className="w-64 space-y-2 p-2">
        <p className="text-xs font-medium text-gray-700 dark:text-gray-300 dark:text-gray-600">
          Reschedule
        </p>
        <Input
          type="date"
          value={dateStr}
          onChange={(e) => setDateStr(e.target.value)}
          className="w-full text-xs"
        />
        <Input
          type="time"
          value={startTime}
          onChange={(e) => setStartTime(e.target.value)}
          className="w-full text-xs"
        />
        <p className="text-xs text-gray-400 dark:text-gray-500">{timezone}</p>
        <select
          value={durationMin}
          onChange={(e) => setDurationMin(Number(e.target.value))}
          className="block w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-950 px-3 py-2 text-xs shadow-sm dark:shadow-none"
        >
          {[15, 30, 45, 60, 90, 120].map((m) => (
            <option key={m} value={m}>
              {formatDuration(m * 60)}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          <Button
            variant="primary"
            size="sm"
            onClick={handleReschedule}
            disabled={!dateStr || !startTime || rescheduleMutation.isPending}
          >
            {rescheduleMutation.isPending ? "…" : "Reschedule"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setRescheduling(false)}
          >
            Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-56 p-2">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
            {status}
            {otherPartyName && (
              <span className="font-normal text-gray-500 dark:text-gray-400 dark:text-gray-500">
                {" "}
                — {otherPartyName}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400 dark:text-gray-500">
            {formatAppointmentDateTime(
              secondsToZonedDateTime(appointment.start_date_time_s, timezone),
            )}
          </p>
        </div>
        <button
          onClick={onClose}
          className="ml-1 rounded p-0.5 text-gray-400 dark:text-gray-500 dark:text-gray-400 hover:text-gray-600 dark:text-gray-400 dark:text-gray-500"
          aria-label="Close appointment details"
        >
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {canConfirm && (
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              await wrapDeferred(
                () => confirmMutation.mutateAsync(),
                "Appointment confirmed",
              );
              onClose();
            }}
            disabled={confirmMutation.isPending}
          >
            {confirmMutation.isPending ? "…" : "Confirm"}
          </Button>
        )}
        {canReschedule && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setRescheduling(true)}
          >
            Reschedule
          </Button>
        )}
        {canCancel && (
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              await wrapDeferred(
                () => cancelMutation.mutateAsync({}),
                "Appointment cancelled",
              );
              onClose();
            }}
            disabled={cancelMutation.isPending}
          >
            {cancelMutation.isPending ? "…" : "Cancel"}
          </Button>
        )}
      </div>
    </div>
  );
}
