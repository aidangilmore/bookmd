"use client";

import { useMemo } from "react";
import {
  useCalendarApp,
  DayFlowCalendar,
  createWeekView,
  createMonthView,
} from "@dayflow/react";
import type { CalendarType } from "@dayflow/core";
import "@dayflow/core/dist/styles.components.css";
import { Temporal } from "temporal-polyfill";
import type { Appointment } from "@/generated/types.gen";
import { useTimeZone } from "@/hooks/useTimeZone";
import { useCalendarSync } from "@/hooks/useCalendarSync";
import { epochSecondsToNs } from "@/lib/temporal-utils";
import { statusLabel } from "@/lib/variants";
import { EmptyState } from "@/components/ui/EmptyState";
import { AppointmentEventPopover } from "@/components/appointments/AppointmentEventDetail";

function buildCalendars(role: "PATIENT" | "PROVIDER"): CalendarType[] {
  return [
    {
      id: "PENDING_PROVIDER",
      name: statusLabel("PENDING_PROVIDER", role),
      readOnly: true,
      colors: {
        eventColor: "#fef3c7",
        eventSelectedColor: "#fde68a",
        lineColor: "#f59e0b",
        textColor: "#92400e",
      },
      darkColors: {
        eventColor: "#78350f",
        eventSelectedColor: "#92400e",
        lineColor: "#fbbf24",
        textColor: "#fde68a",
      },
    },
    {
      id: "PENDING_PATIENT",
      name: statusLabel("PENDING_PATIENT", role),
      readOnly: true,
      colors: {
        eventColor: "#ffedd5",
        eventSelectedColor: "#fed7aa",
        lineColor: "#f97316",
        textColor: "#9a3412",
      },
      darkColors: {
        eventColor: "#7c2d12",
        eventSelectedColor: "#9a3412",
        lineColor: "#fb923c",
        textColor: "#fed7aa",
      },
    },
    {
      id: "CONFIRMED",
      name: "Confirmed",
      readOnly: true,
      colors: {
        eventColor: "#dcfce7",
        eventSelectedColor: "#bbf7d0",
        lineColor: "#22c55e",
        textColor: "#166534",
      },
      darkColors: {
        eventColor: "#14532d",
        eventSelectedColor: "#166534",
        lineColor: "#4ade80",
        textColor: "#bbf7d0",
      },
    },
    {
      id: "CANCELLED",
      name: "Cancelled",
      readOnly: true,
      colors: {
        eventColor: "#f1f5f9",
        eventSelectedColor: "#e2e8f0",
        lineColor: "#94a3b8",
        textColor: "#475569",
      },
      darkColors: {
        eventColor: "#1e293b",
        eventSelectedColor: "#334155",
        lineColor: "#64748b",
        textColor: "#94a3b8",
      },
    },
  ];
}

interface AppointmentCalendarProps {
  appointments: Appointment[];
  userRole: "PATIENT" | "PROVIDER";
  partyNames?: Record<string, string>;
}

const VIEW_OPTIONS = ["week", "month"] as const;
const noop = () => {
  /* no-op */
};

export function AppointmentCalendar({
  appointments,
  userRole,
  partyNames,
}: AppointmentCalendarProps) {
  const timezone = useTimeZone();

  const calendars = useMemo(() => buildCalendars(userRole), [userRole]);

  const events = useMemo(() => {
    return appointments.map((a) => {
      const otherId = userRole === "PATIENT" ? a.provider_id : a.patient_id;
      const otherName = partyNames?.[otherId];
      const title = otherName
        ? `${statusLabel(a.status, userRole)} — ${otherName}`
        : statusLabel(a.status, userRole);
      return {
        id: a.id,
        title,
        calendarId: a.status,
        start: Temporal.Instant.fromEpochNanoseconds(
          epochSecondsToNs(a.start_date_time_s),
        ).toZonedDateTimeISO(timezone),
        end: Temporal.Instant.fromEpochNanoseconds(
          epochSecondsToNs(a.end_date_time_s),
        ).toZonedDateTimeISO(timezone),
        editable: false,
        meta: { appointmentId: a.id },
      };
    });
  }, [appointments, timezone, userRole, partyNames]);

  const calendar = useCalendarApp({
    views: [createWeekView({ showAllDay: false }), createMonthView()],
    events,
    defaultView: "week",
    timeZone: timezone,
    useEventDetailPanel: true,
    eventDetailTrigger: "click",
    calendars,
    defaultCalendar: "CONFIRMED",
    theme: { mode: "auto" },
  });

  useCalendarSync(events, calendar);

  if (appointments.length === 0) {
    return (
      <EmptyState
        message="No appointments to show."
        icon={
          <svg
            className="mb-3 h-12 w-12 text-gray-300 dark:text-gray-600"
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
      />
    );
  }

  return (
    <div
      className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950"
      style={
        {
          height: 800,
          "--df-calendar-height": "800px",
          scrollbarGutter: "stable",
        } as React.CSSProperties
      }
    >
      <DayFlowCalendar
        calendar={calendar}
        eventContextMenu={() => null}
        gridContextMenu={() => null}
        eventDetailContent={({ event, onClose }) => {
          const raw = event.meta?.["appointmentId"];
          const id = typeof raw === "string" ? raw : undefined;
          if (!id) return null;
          return (
            <AppointmentEventPopover
              appointmentId={id}
              userRole={userRole}
              onClose={onClose ?? noop}
            />
          );
        }}
        calendarHeader={({ calendar: cal }) => {
          const view = cal.getCurrentView()?.type ?? "week";
          return (
            <div className="flex items-center gap-1 border-b px-3 py-2">
              {VIEW_OPTIONS.map((v) => (
                <button
                  key={v}
                  onClick={() => cal.changeView(v)}
                  aria-pressed={view === v}
                  className={`rounded px-3 py-1 text-xs font-medium capitalize transition-colors ${view === v ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" : "text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"}`}
                >
                  {v}
                </button>
              ))}
            </div>
          );
        }}
      />
    </div>
  );
}
