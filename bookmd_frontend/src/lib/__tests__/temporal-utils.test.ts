import { describe, it, expect } from "vitest";
import { Temporal } from "temporal-polyfill";
import {
  epochSecondsToNs,
  epochNsToSeconds,
  secondsToZonedDateTime,
  nanosToInstant,
  formatAppointmentDateTime,
  formatDate,
  formatTime,
  appointmentDurationSeconds,
  formatDuration,
  durationToSeconds,
  defaultStartDateTime,
  computeEndEpochSeconds,
} from "@/lib/temporal-utils";

// ---------------------------------------------------------------------------
// epochSecondsToNs
// ---------------------------------------------------------------------------
describe("epochSecondsToNs", () => {
  it("converts a positive epoch second to nanoseconds", () => {
    expect(epochSecondsToNs(1)).toBe(1_000_000_000n);
  });

  it("converts zero", () => {
    expect(epochSecondsToNs(0)).toBe(0n);
  });

  it("handles large values", () => {
    // 2040-01-01 approx
    const large = 2208988800;
    expect(epochSecondsToNs(large)).toBe(2208988800n * 1_000_000_000n);
  });
});

// ---------------------------------------------------------------------------
// epochNsToSeconds
// ---------------------------------------------------------------------------
describe("epochNsToSeconds", () => {
  it("converts bigint nanoseconds to seconds", () => {
    expect(epochNsToSeconds(5_000_000_000n)).toBe(5);
  });

  it("converts number nanoseconds to seconds", () => {
    expect(epochNsToSeconds(5_000_000_000)).toBe(5);
  });

  it("handles zero", () => {
    expect(epochNsToSeconds(0n)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// secondsToZonedDateTime
// ---------------------------------------------------------------------------
describe("secondsToZonedDateTime", () => {
  it("creates a ZonedDateTime in the given timezone", () => {
    // Use a known instant: 2025-01-15T12:00:00Z = 1736942400
    const epoch = 1736942400;
    const result = secondsToZonedDateTime(epoch, "America/New_York");
    expect(result).toBeInstanceOf(Temporal.ZonedDateTime);
    expect(result.timeZoneId).toBe("America/New_York");
    // 12:00 UTC = 07:00 EST
    expect(result.hour).toBe(7);
  });

  it("handles UTC timezone", () => {
    const epoch = 1736942400;
    const result = secondsToZonedDateTime(epoch, "UTC");
    expect(result.hour).toBe(12);
  });
});

// ---------------------------------------------------------------------------
// nanosToInstant
// ---------------------------------------------------------------------------
describe("nanosToInstant", () => {
  it("creates an Instant from nanoseconds", () => {
    const result = nanosToInstant(1_000_000_000n);
    expect(result).toBeInstanceOf(Temporal.Instant);
    expect(result.epochNanoseconds).toBe(1_000_000_000n);
  });

  it("round-trips with epochSecondsToNs", () => {
    const seconds = 1736942400;
    const ns = epochSecondsToNs(seconds);
    const instant = nanosToInstant(ns);
    expect(epochNsToSeconds(instant.epochNanoseconds)).toBe(seconds);
  });
});

// ---------------------------------------------------------------------------
// formatAppointmentDateTime
// ---------------------------------------------------------------------------
describe("formatAppointmentDateTime", () => {
  it("formats morning time correctly", () => {
    // 2025-01-15T09:30:00 EST = 2025-01-15T14:30:00Z
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 9,
      minute: 30,
      timeZone: "America/New_York",
    });
    const result = formatAppointmentDateTime(zdt);
    expect(result).toContain("Jan 15, 2025");
    expect(result).toContain("9:30 AM");
  });

  it("formats afternoon time correctly", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 14,
      minute: 0,
      timeZone: "America/New_York",
    });
    const result = formatAppointmentDateTime(zdt);
    expect(result).toContain("2:00 PM");
  });

  it("handles midnight as 12:00 AM", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 0,
      minute: 0,
      timeZone: "America/New_York",
    });
    const result = formatAppointmentDateTime(zdt);
    expect(result).toContain("12:00 AM");
  });

  it("handles noon as 12:00 PM", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 12,
      minute: 0,
      timeZone: "America/New_York",
    });
    const result = formatAppointmentDateTime(zdt);
    expect(result).toContain("12:00 PM");
  });
});

// ---------------------------------------------------------------------------
// formatDate
// ---------------------------------------------------------------------------
describe("formatDate", () => {
  it("returns date string with weekday, month, day, year", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 3,
      day: 22,
      timeZone: "America/New_York",
    });
    // March 22, 2025 is a Saturday
    const result = formatDate(zdt);
    expect(result).toMatch(/Sat, Mar 22, 2025/);
  });
});

// ---------------------------------------------------------------------------
// formatTime
// ---------------------------------------------------------------------------
describe("formatTime", () => {
  it("formats morning time", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 8,
      minute: 5,
      timeZone: "America/New_York",
    });
    expect(formatTime(zdt)).toBe("8:05 AM");
  });

  it("pads minutes with leading zero", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 14,
      minute: 0,
      timeZone: "America/New_York",
    });
    expect(formatTime(zdt)).toBe("2:00 PM");
  });

  it("handles midnight", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 0,
      minute: 0,
      timeZone: "America/New_York",
    });
    expect(formatTime(zdt)).toBe("12:00 AM");
  });

  it("handles noon", () => {
    const zdt = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 12,
      minute: 0,
      timeZone: "America/New_York",
    });
    expect(formatTime(zdt)).toBe("12:00 PM");
  });
});

// ---------------------------------------------------------------------------
// appointmentDurationSeconds
// ---------------------------------------------------------------------------
describe("appointmentDurationSeconds", () => {
  it("computes duration between two epoch timestamps", () => {
    const start = 1700000000;
    const end = 1700003600; // 1 hour later
    expect(appointmentDurationSeconds(start, end)).toBe(3600);
  });

  it("returns zero for same timestamp", () => {
    expect(appointmentDurationSeconds(1700000000, 1700000000)).toBe(0);
  });

  it("handles 30-minute duration", () => {
    expect(appointmentDurationSeconds(1700000000, 1700001800)).toBe(1800);
  });
});

// ---------------------------------------------------------------------------
// formatDuration
// ---------------------------------------------------------------------------
describe("formatDuration", () => {
  it("formats minutes only", () => {
    expect(formatDuration(1800)).toBe("30 min");
  });

  it("formats hours only", () => {
    expect(formatDuration(7200)).toBe("2 hr");
  });

  it("formats hours and minutes", () => {
    expect(formatDuration(4500)).toBe("1 hr 15 min");
  });

  it("formats zero seconds", () => {
    expect(formatDuration(0)).toBe("0 min");
  });

  it("formats single hour", () => {
    expect(formatDuration(3600)).toBe("1 hr");
  });
});

// ---------------------------------------------------------------------------
// durationToSeconds
// ---------------------------------------------------------------------------
describe("durationToSeconds", () => {
  it("converts a Temporal.Duration to seconds", () => {
    const dur = Temporal.Duration.from({ hours: 1, minutes: 30 });
    expect(durationToSeconds(dur)).toBe(5400);
  });

  it("converts a plain object to seconds", () => {
    expect(durationToSeconds({ hours: 2, minutes: 15 })).toBe(8100);
  });

  it("converts zero duration", () => {
    expect(durationToSeconds({ hours: 0, minutes: 0 })).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// defaultStartDateTime
// ---------------------------------------------------------------------------
describe("defaultStartDateTime", () => {
  it("rounds up to the nearest half-hour", () => {
    // 10:05 → should round to 10:30
    const now = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 10,
      minute: 5,
      timeZone: "America/New_York",
    });
    const result = defaultStartDateTime(now);
    expect(result.time).toBe("10:30");
    expect(result.date).toBe("2025-01-15");
  });

  it("returns exact half-hour if already on the mark", () => {
    const now = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 14,
      minute: 30,
      timeZone: "America/New_York",
    });
    const result = defaultStartDateTime(now);
    expect(result.time).toBe("14:30");
  });

  it("wraps to next day when rounding past midnight", () => {
    // 23:45 → rounds to 00:00 next day
    const now = Temporal.ZonedDateTime.from({
      year: 2025,
      month: 1,
      day: 15,
      hour: 23,
      minute: 45,
      timeZone: "America/New_York",
    });
    const result = defaultStartDateTime(now);
    expect(result.time).toBe("00:00");
    expect(result.date).toBe("2025-01-16");
  });
});

// ---------------------------------------------------------------------------
// computeEndEpochSeconds
// ---------------------------------------------------------------------------
describe("computeEndEpochSeconds", () => {
  it("adds minutes to start epoch seconds", () => {
    expect(computeEndEpochSeconds(1700000000, 30)).toBe(1700001800);
  });

  it("handles zero duration", () => {
    expect(computeEndEpochSeconds(1700000000, 0)).toBe(1700000000);
  });
});
