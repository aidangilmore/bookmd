import { useEffect, useRef } from "react";

interface SyncEvent {
  id: string;
  title: string;
  calendarId?: string;
  start: { toString(): string };
  end: { toString(): string };
  editable?: boolean;
}

interface SyncCalendar {
  getAllEvents(): Array<{ id: string }>;
  applyEventsChanges(
    changes: {
      add?: SyncEvent[];
      delete?: string[];
    },
    isPending?: boolean,
    source?: string,
  ): void;
}

/**
 * Keep DayFlow calendar events in sync after data refetches.
 * Compares serialized content (not just IDs) so reschedules and
 * status changes are detected without replacing identical events.
 */
export function useCalendarSync(events: SyncEvent[], calendar: SyncCalendar) {
  const prevHash = useRef<string>("");

  useEffect(() => {
    const nextHash = JSON.stringify(
      events.map((e) => ({
        id: e.id,
        calendarId: e.calendarId,
        start: e.start.toString(),
        end: e.end.toString(),
      })),
    );
    if (nextHash === prevHash.current) return;
    prevHash.current = nextHash;

    const currentIds = calendar.getAllEvents().map((e) => e.id);
    if (currentIds.length > 0) {
      calendar.applyEventsChanges({ delete: currentIds });
    }
    if (events.length > 0) {
      calendar.applyEventsChanges({ add: events });
    }
  }, [events, calendar]);
}
