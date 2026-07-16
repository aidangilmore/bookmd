"use client";

import { useMemo } from "react";
import { useAppointments } from "@/hooks/useAppointments";
import { useUsers } from "@/hooks/useUsers";
import { AppointmentCalendar } from "@/components/appointments/AppointmentCalendar";
import { Skeleton } from "@/components/ui/Skeleton";

export default function ProviderDashboardPage() {
  const { data, isLoading } = useAppointments({});
  const { data: users } = useUsers({ limit: 100 });

  const partyNames = useMemo(() => {
    const map: Record<string, string> = {};
    users?.data?.forEach((u) => {
      map[u.id] = `${u.first_name} ${u.last_name}`;
    });
    return map;
  }, [users]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Appointments
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
            Click an appointment to view details. Colors indicate status.
          </p>
        </div>
      </div>

      <div className="mt-2 flex gap-3 text-xs text-gray-500 dark:text-gray-400 dark:text-gray-500">
        <span className="flex items-center gap-1">
          <span
            className="h-3 w-3 rounded-sm bg-amber-200"
            aria-hidden="true"
          />{" "}
          Action Required
        </span>
        <span className="flex items-center gap-1">
          <span
            className="h-3 w-3 rounded-sm bg-orange-200"
            aria-hidden="true"
          />{" "}
          Pending
        </span>
        <span className="flex items-center gap-1">
          <span
            className="h-3 w-3 rounded-sm bg-green-200"
            aria-hidden="true"
          />{" "}
          Confirmed
        </span>
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-sm bg-gray-200" aria-hidden="true" />{" "}
          Cancelled
        </span>
      </div>

      <div className="mt-4">
        {isLoading ? (
          <Skeleton className="h-[650px]" />
        ) : (
          <AppointmentCalendar
            appointments={data?.data ?? []}
            userRole="PROVIDER"
            partyNames={partyNames}
          />
        )}
      </div>
    </div>
  );
}
