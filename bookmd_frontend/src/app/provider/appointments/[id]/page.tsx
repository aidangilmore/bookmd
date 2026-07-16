"use client";

import { useParams } from "next/navigation";
import { useAppointment } from "@/hooks/useAppointments";
import { useUser } from "@/hooks/useUsers";
import { useProvider } from "@/hooks/useProviders";
import { DateTimeDisplay } from "@/components/ui/DateTimeDisplay";
import { ConfirmAppointmentButton } from "@/components/booking/ConfirmAppointmentButton";
import { RescheduleAppointmentForm } from "@/components/booking/RescheduleAppointmentForm";
import { BackLink } from "@/components/ui/BackLink";
import { Badge } from "@/components/ui/Badge";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/Skeleton";
import { appointmentStatusToBadgeVariant, statusLabel } from "@/lib/variants";
import {
  appointmentDurationSeconds,
  formatDuration,
} from "@/lib/temporal-utils";

export default function ProviderAppointmentDetailPage() {
  const params = useParams();
  const appointmentId = params?.id as string;
  const { data: appointment, isLoading } = useAppointment(appointmentId);
  const { data: patient } = useUser(appointment?.patient_id ?? "");
  const { data: providerInfo } = useProvider(appointment?.provider_id ?? "");

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="flex flex-col items-center py-12">
        <p className="text-gray-500 dark:text-gray-400 dark:text-gray-500">
          Appointment not found.
        </p>
        <BackLink href="/provider" className="mt-4">
          ← Back to dashboard
        </BackLink>
      </div>
    );
  }

  const duration = appointmentDurationSeconds(
    appointment.start_date_time_s,
    appointment.end_date_time_s,
  );

  const canConfirm = appointment.status === "PENDING_PROVIDER";
  const canReschedule = appointment.status === "PENDING_PROVIDER";

  const minDurationS = providerInfo?.min_appointment_duration_s ?? 300;
  const maxDurationS = providerInfo?.max_appointment_duration_s ?? 3600;

  return (
    <div>
      <BackLink href="/provider">← Back to dashboard</BackLink>

      <div className="mt-3">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Appointment Details
          </h1>
          <Badge variant={appointmentStatusToBadgeVariant(appointment.status)}>
            {statusLabel(appointment.status, "PROVIDER")}
          </Badge>
        </div>

        {appointment.in_flight_event?.projected && (
          <Alert variant="info" className="mt-2">
            This appointment has a pending change that hasn&apos;t been
            committed yet.
          </Alert>
        )}
      </div>

      <div className="mt-6 rounded-lg border bg-white dark:bg-gray-950 p-6 shadow-sm dark:shadow-none">
        <dl className="space-y-3">
          <div>
            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500">
              Date & Time
            </dt>
            <dd className="text-gray-900 dark:text-gray-100">
              <DateTimeDisplay
                epochSeconds={appointment.start_date_time_s}
                format="full"
              />{" "}
              –{" "}
              <DateTimeDisplay
                epochSeconds={appointment.end_date_time_s}
                format="time-only"
              />
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500">
              Duration
            </dt>
            <dd className="text-gray-900 dark:text-gray-100">
              {formatDuration(duration)}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500">
              Patient
            </dt>
            <dd className="text-gray-900 dark:text-gray-100">
              {patient
                ? `${patient.first_name} ${patient.last_name}`
                : appointment.patient_id}
            </dd>
          </div>
          {appointment.cancellation_reason && (
            <div>
              <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500">
                Cancellation Reason
              </dt>
              <dd className="text-gray-900 dark:text-gray-100">
                {appointment.cancellation_reason}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-6 flex gap-3">
          {canConfirm && (
            <ConfirmAppointmentButton
              appointmentId={appointmentId}
              userRole="PROVIDER"
            />
          )}
          {canReschedule && (
            <RescheduleAppointmentForm
              appointmentId={appointmentId}
              currentStartS={appointment.start_date_time_s}
              currentEndS={appointment.end_date_time_s}
              minDurationS={minDurationS}
              maxDurationS={maxDurationS}
            />
          )}
        </div>
      </div>
    </div>
  );
}
