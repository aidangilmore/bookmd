"use client";

import { useTimeZone } from "@/hooks/useTimeZone";
import {
  secondsToZonedDateTime,
  formatAppointmentDateTime,
  formatDate,
  formatTime,
} from "@/lib/temporal-utils";

interface DateTimeDisplayProps {
  epochSeconds: number;
  format?: "full" | "date-only" | "time-only";
  className?: string;
}

export function DateTimeDisplay({
  epochSeconds,
  format = "full",
  className,
}: DateTimeDisplayProps) {
  const timezone = useTimeZone();
  const zdt = secondsToZonedDateTime(epochSeconds, timezone);

  let text: string;
  switch (format) {
    case "date-only":
      text = formatDate(zdt);
      break;
    case "time-only":
      text = formatTime(zdt);
      break;
    default:
      text = formatAppointmentDateTime(zdt);
  }

  return <span className={className}>{text}</span>;
}
