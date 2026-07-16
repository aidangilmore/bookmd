"use client";

import { AppointmentCard } from "./AppointmentCard";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Appointment } from "@/generated/types.gen";

interface AppointmentListProps {
  appointments: Appointment[];
  role: "PATIENT" | "PROVIDER";
  emptyMessage?: string;
  emptyCTA?: { label: string; onClick: () => void };
  otherPartyNames?: Record<string, string>;
}

export function AppointmentList({
  appointments,
  role,
  emptyMessage = "No appointments found.",
  emptyCTA,
  otherPartyNames,
}: AppointmentListProps) {
  if (appointments.length === 0) {
    return (
      <EmptyState
        message={emptyMessage}
        icon={
          <svg
            className="mb-3 h-12 w-12 text-gray-400 dark:text-gray-500"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
            />
          </svg>
        }
        action={emptyCTA}
      />
    );
  }

  return (
    <div className="space-y-3" role="list">
      {appointments.map((appt) => {
        const otherPartyId =
          role === "PATIENT" ? appt.provider_id : appt.patient_id;
        return (
          <div key={appt.id} role="listitem">
            <AppointmentCard
              appointment={appt}
              role={role}
              showOtherParty
              otherPartyName={
                otherPartyNames?.[otherPartyId] ??
                (otherPartyNames ? "—" : "Loading…")
              }
            />
          </div>
        );
      })}
    </div>
  );
}
