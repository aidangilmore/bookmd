import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useCalendarSync } from "@/hooks/useCalendarSync";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface MockEvent {
  id: string;
  title: string;
  calendarId?: string;
  start: { toString(): string };
  end: { toString(): string };
  editable?: boolean;
}

function makeEvent(id: string, start: string, end: string): MockEvent {
  return {
    id,
    title: `Event ${id}`,
    start: { toString: () => start },
    end: { toString: () => end },
  };
}

function makeMockCalendar(existingIds: string[] = []) {
  const getAllEvents = vi.fn(() => existingIds.map((id) => ({ id })));
  const applyEventsChanges = vi.fn();
  return { getAllEvents, applyEventsChanges };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("useCalendarSync", () => {
  it("adds events when calendar is empty", () => {
    const calendar = makeMockCalendar([]);
    const events = [
      makeEvent("1", "2025-01-15T10:00:00Z", "2025-01-15T11:00:00Z"),
    ];

    renderHook(() => useCalendarSync(events, calendar));

    expect(calendar.getAllEvents).toHaveBeenCalled();
    expect(calendar.applyEventsChanges).toHaveBeenCalledWith({ add: events });
    // Should not delete when calendar is empty
    const deleteCalls = calendar.applyEventsChanges.mock.calls.filter(
      (call: unknown[]) => (call[0] as Record<string, unknown>).delete,
    );
    expect(deleteCalls).toHaveLength(0);
  });

  it("deletes old events and adds new events when events change", () => {
    const calendar = makeMockCalendar(["old-1", "old-2"]);
    const events = [
      makeEvent("new-1", "2025-01-15T10:00:00Z", "2025-01-15T11:00:00Z"),
    ];

    renderHook(() => useCalendarSync(events, calendar));

    // Should delete existing IDs
    expect(calendar.applyEventsChanges).toHaveBeenCalledWith({
      delete: ["old-1", "old-2"],
    });
    // Should add new events
    expect(calendar.applyEventsChanges).toHaveBeenCalledWith({ add: events });
  });

  it("does nothing when events are identical (hash unchanged)", () => {
    const calendar = makeMockCalendar(["1"]);
    const events = [
      makeEvent("1", "2025-01-15T10:00:00Z", "2025-01-15T11:00:00Z"),
    ];

    // First render — applies changes
    const { rerender } = renderHook(
      ({ events: evts, calendar: cal }) => useCalendarSync(evts, cal),
      { initialProps: { events, calendar } },
    );
    expect(calendar.applyEventsChanges).toHaveBeenCalledTimes(2); // delete + add

    // Re-render with same events — should NOT apply again
    calendar.applyEventsChanges.mockClear();
    rerender({ events, calendar });
    expect(calendar.applyEventsChanges).not.toHaveBeenCalled();
  });

  it("detects changes when event times differ (same ID)", () => {
    const calendar = makeMockCalendar(["1"]);
    const events1 = [
      makeEvent("1", "2025-01-15T10:00:00Z", "2025-01-15T11:00:00Z"),
    ];

    const { rerender } = renderHook(
      ({ events: evts, calendar: cal }) => useCalendarSync(evts, cal),
      { initialProps: { events: events1, calendar } },
    );
    expect(calendar.applyEventsChanges).toHaveBeenCalledTimes(2);

    // Same ID but different time
    calendar.applyEventsChanges.mockClear();
    const events2 = [
      makeEvent("1", "2025-01-15T13:00:00Z", "2025-01-15T14:00:00Z"),
    ];
    rerender({ events: events2, calendar });

    expect(calendar.applyEventsChanges).toHaveBeenCalledTimes(2); // delete + add again
  });

  it("handles empty events array (clears all)", () => {
    const calendar = makeMockCalendar(["1", "2"]);
    const events: MockEvent[] = [];

    renderHook(() => useCalendarSync(events, calendar));

    // Should delete existing IDs
    expect(calendar.applyEventsChanges).toHaveBeenCalledWith({
      delete: ["1", "2"],
    });
    // Should NOT add (events is empty)
    const addCalls = calendar.applyEventsChanges.mock.calls.filter(
      (call: unknown[]) => (call[0] as Record<string, unknown>).add,
    );
    expect(addCalls).toHaveLength(0);
  });

  it("does nothing when both events and existing events are empty", () => {
    const calendar = makeMockCalendar([]);
    const events: MockEvent[] = [];

    renderHook(() => useCalendarSync(events, calendar));

    // No changes should be applied
    expect(calendar.applyEventsChanges).not.toHaveBeenCalled();
  });
});
