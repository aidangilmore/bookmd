"use client";

import { useRouter } from "next/navigation";
import { DateTimeDisplay } from "@/components/ui/DateTimeDisplay";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  cn,
  appointmentStatusToBadgeVariant,
  statusLabel,
} from "@/lib/variants";
import {
  formatDuration,
  appointmentDurationSeconds,
} from "@/lib/temporal-utils";
import type { Appointment } from "@/generated/types.gen";

interface AppointmentCardProps {
  appointment: Appointment;
  role: "PATIENT" | "PROVIDER";
  showOtherParty?: boolean;
  otherPartyName?: string;
  onAction?: () => void;
}

export function AppointmentCard({
  appointment,
  role,
  showOtherParty,
  otherPartyName,
  onAction,
}: AppointmentCardProps) {
  const router = useRouter();
  const duration = appointmentDurationSeconds(
    appointment.start_date_time_s,
    appointment.end_date_time_s,
  );

  const detailHref =
    role === "PATIENT"
      ? `/patient/appointments/${appointment.id}`
      : `/provider/appointments/${appointment.id}`;

  const hasInFlight =
    appointment.in_flight_event && appointment.in_flight_event.projected;

  return (
    <div
      role="article"
      aria-label={`Appointment on ${appointment.start_date_time_s}`}
      className={cn(
        "rounded-lg border bg-white dark:bg-gray-950 p-4 shadow-sm dark:shadow-none transition-shadow hover:shadow-md dark:hover:shadow-none",
        hasInFlight && "border-l-4 border-l-primary-400",
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Badge
              variant={appointmentStatusToBadgeVariant(appointment.status)}
            >
              {statusLabel(appointment.status, role)}
            </Badge>
            {hasInFlight && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600"
                aria-label="Pending confirmation"
              >
                <span
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500"
                  aria-hidden="true"
                />
                Pending
              </span>
            )}
          </div>

          <div className="mt-2 space-y-1">
            <p className="font-medium text-gray-900 dark:text-gray-100">
              <DateTimeDisplay
                epochSeconds={appointment.start_date_time_s}
                format="full"
              />
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
              Duration: {formatDuration(duration)}
            </p>
            {showOtherParty && otherPartyName && (
              <p className="text-sm text-gray-600 dark:text-gray-400 dark:text-gray-500">
                {role === "PATIENT" ? "Provider" : "Patient"}:{" "}
                <span className="font-medium">{otherPartyName}</span>
              </p>
            )}
            {appointment.cancellation_reason && (
              <p className="text-sm text-gray-400 dark:text-gray-500">
                Reason: {appointment.cancellation_reason}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push(detailHref)}
          >
            View
          </Button>
          {onAction && (
            <Button variant="ghost" size="sm" onClick={onAction}>
              Details
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
