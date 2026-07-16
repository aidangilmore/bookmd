import { Temporal } from "temporal-polyfill";

/**
 * Convert epoch seconds (number) to epoch nanoseconds (bigint).
 * temporal-polyfill v0.3.x uses nanoseconds, not seconds.
 */
export function epochSecondsToNs(seconds: number): bigint {
  return BigInt(seconds) * 1_000_000_000n;
}

/**
 * Convert epoch nanoseconds (bigint) to epoch seconds (number).
 */
export function epochNsToSeconds(ns: bigint | number): number {
  if (typeof ns === "number") return ns / 1_000_000_000;
  return Number(ns / 1_000_000_000n);
}

/**
 * Convert epoch seconds to a Temporal.ZonedDateTime in the given timezone.
 */
export function secondsToZonedDateTime(
  epochSeconds: number,
  timezone: string,
): Temporal.ZonedDateTime {
  return Temporal.Instant.fromEpochNanoseconds(
    epochSecondsToNs(epochSeconds),
  ).toZonedDateTimeISO(timezone);
}

/**
 * Convert epoch nanoseconds to a Temporal.Instant.
 */
export function nanosToInstant(epochNanos: bigint): Temporal.Instant {
  return Temporal.Instant.fromEpochNanoseconds(epochNanos);
}

/**
 * Format a ZonedDateTime for full display: "Tue, Jan 15, 2026, 10:00 AM"
 */
export function formatAppointmentDateTime(zdt: Temporal.ZonedDateTime): string {
  const date = zdt.toPlainDate();
  const time = zdt.toPlainTime();

  const weekday = date.toLocaleString("en-US", { weekday: "short" });
  const month = date.toLocaleString("en-US", { month: "short" });
  const day = date.day;
  const year = date.year;
  const hour = time.hour;
  const minute = time.minute;
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${weekday}, ${month} ${day}, ${year}, ${displayHour}:${minute
    .toString()
    .padStart(2, "0")} ${period}`;
}

/**
 * Format a ZonedDateTime for date-only display: "Tue, Jan 15, 2026"
 */
export function formatDate(zdt: Temporal.ZonedDateTime): string {
  return zdt.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Format a ZonedDateTime for time-only display: "10:00 AM"
 */
export function formatTime(zdt: Temporal.ZonedDateTime): string {
  const time = zdt.toPlainTime();
  const hour = time.hour;
  const minute = time.minute;
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minute.toString().padStart(2, "0")} ${period}`;
}

/**
 * Compute the duration in seconds between two epoch-second timestamps.
 */
export function appointmentDurationSeconds(
  startS: number,
  endS: number,
): number {
  const start = Temporal.Instant.fromEpochNanoseconds(epochSecondsToNs(startS));
  const end = Temporal.Instant.fromEpochNanoseconds(epochSecondsToNs(endS));
  return end.since(start).total("seconds");
}

/**
 * Format duration in seconds to a human-readable string: "30 min" or "1 hr 15 min"
 */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0 && minutes > 0) return `${hours} hr ${minutes} min`;
  if (hours > 0) return `${hours} hr`;
  return `${minutes} min`;
}

/**
 * Convert a Temporal.Duration to total seconds (for API calls).
 */
export function durationToSeconds(
  duration: Temporal.Duration | { hours: number; minutes: number },
): number {
  if (duration instanceof Temporal.Duration) {
    return duration.total("seconds");
  }
  return duration.hours * 3600 + duration.minutes * 60;
}

/**
 * Return { time, date } strings for the nearest half-hour mark at or after now.
 * When rounding wraps past midnight, the date advances to tomorrow.
 */
export function defaultStartDateTime(now: Temporal.ZonedDateTime) {
  const totalMinutes = now.hour * 60 + now.minute;
  const rounded = Math.ceil(totalMinutes / 30) * 30;
  const h = Math.floor(rounded / 60) % 24;
  const m = rounded % 60;
  const time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  const date =
    rounded >= 1440
      ? now.toPlainDate().add({ days: 1 }).toString()
      : now.toPlainDate().toString();
  return { time, date };
}

/**
 * Compute the end epoch seconds given start seconds and duration in minutes.
 */
export function computeEndEpochSeconds(
  startEpochSeconds: number,
  durationMinutes: number,
): number {
  return startEpochSeconds + durationMinutes * 60;
}
