"use client";

import { useMemo, useCallback, useEffect } from "react";
import {
  useCalendarApp,
  DayFlowCalendar,
  createWeekView,
  createMonthView,
} from "@dayflow/react";
import type { Event as DayflowEvent, CalendarType } from "@dayflow/core";
import { createDragPlugin } from "@dayflow/plugin-drag";
import "@dayflow/core/dist/styles.components.css";
import { Temporal } from "temporal-polyfill";
import { useProviderAvailability } from "@/hooks/useAppointments";
import { useTimeZone } from "@/hooks/useTimeZone";
import { useCalendarSync } from "@/hooks/useCalendarSync";
import { epochNsToSeconds, epochSecondsToNs } from "@/lib/temporal-utils";

const CALENDARS: CalendarType[] = [
  {
    id: "booking",
    name: "New Appointment",
    colors: {
      eventColor: "#dbeafe",
      eventSelectedColor: "#bfdbfe",
      lineColor: "#3b82f6",
      textColor: "#1e40af",
    },
    darkColors: {
      eventColor: "#1e3a5f",
      eventSelectedColor: "#1e40af",
      lineColor: "#60a5fa",
      textColor: "#bfdbfe",
    },
  },
  {
    id: "occupied",
    name: "Booked",
    readOnly: true,
    colors: {
      eventColor: "#e5e7eb",
      eventSelectedColor: "#d1d5db",
      lineColor: "#d1d5db",
      textColor: "#9ca3af",
    },
    darkColors: {
      eventColor: "#1f2937",
      eventSelectedColor: "#374151",
      lineColor: "#6b7280",
      textColor: "#9ca3af",
    },
  },
];

interface ProviderCalendarProps {
  providerId: string;
  providerTimezone?: string;
  onSlotSelect?: (
    start: Temporal.ZonedDateTime,
    end: Temporal.ZonedDateTime,
    draftEventId: string,
  ) => void;
  onDraftCleanup?: (cleanup: (eventId: string) => void) => void;
}

const VIEW_OPTIONS = ["week", "month"] as const;

export function ProviderCalendar({
  providerId,
  providerTimezone,
  onSlotSelect,
  onDraftCleanup,
}: ProviderCalendarProps) {
  const userTimezone = useTimeZone();
  const now = Temporal.Now.zonedDateTimeISO(userTimezone);

  const weekStart = now.subtract({ days: now.dayOfWeek - 1 }).startOfDay();
  const windowEnd = weekStart.add({ weeks: 4 });

  const { data: occupiedSlots } = useProviderAvailability(providerId, {
    start_date_time_s: epochNsToSeconds(weekStart.epochNanoseconds),
    end_date_time_s: epochNsToSeconds(windowEnd.epochNanoseconds),
  });

  const events = useMemo(() => {
    if (!occupiedSlots?.data) return [];
    return occupiedSlots.data.map((slot) => ({
      id: slot.appointment_id ?? `slot-${slot.start_date_time_s}`,
      title: "Booked",
      calendarId: "occupied",
      start: Temporal.Instant.fromEpochNanoseconds(
        epochSecondsToNs(slot.start_date_time_s),
      ).toZonedDateTimeISO(userTimezone),
      end: Temporal.Instant.fromEpochNanoseconds(
        epochSecondsToNs(slot.end_date_time_s),
      ).toZonedDateTimeISO(userTimezone),
      editable: false,
    }));
  }, [occupiedSlots, userTimezone]);

  const handleEventCreate = useCallback(
    (event: DayflowEvent) => {
      if (!onSlotSelect) return;
      onSlotSelect(
        event.start as Temporal.ZonedDateTime,
        event.end as Temporal.ZonedDateTime,
        event.id,
      );
    },
    [onSlotSelect],
  );

  const calendar = useCalendarApp({
    views: [
      createWeekView({
        showAllDay: false,
        ...(providerTimezone && providerTimezone !== userTimezone
          ? { secondaryTimeZone: providerTimezone }
          : {}),
      }),
      createMonthView(),
    ],
    useCalendarHeader: false,
    events,
    defaultView: "week",
    timeZone: userTimezone,
    calendars: CALENDARS,
    defaultCalendar: "booking",
    theme: { mode: "auto" },
    plugins: [
      createDragPlugin({
        enableDrag: false,
        enableResize: false,
        enableCreate: true,
      }),
    ],
    callbacks: { onEventCreate: handleEventCreate },
  });

  useCalendarSync(events, calendar);

  useEffect(() => {
    onDraftCleanup?.((eventId: string) => {
      calendar.applyEventsChanges({ delete: [eventId] });
    });
  }, [calendar, onDraftCleanup]);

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
