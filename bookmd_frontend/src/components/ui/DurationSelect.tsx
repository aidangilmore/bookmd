"use client";

import { useMemo } from "react";
import { inputVariants } from "@/lib/variants";
import { formatDuration } from "@/lib/temporal-utils";

interface DurationSelectProps {
  value: number;
  onChange: (minutes: number) => void;
  minSeconds: number;
  maxSeconds: number;
  className?: string;
}

export function DurationSelect({
  value,
  onChange,
  minSeconds,
  maxSeconds,
  className,
}: DurationSelectProps) {
  const options = useMemo(() => {
    const minMinutes = Math.ceil(minSeconds / 60 / 15) * 15;
    const maxMinutes = Math.floor(maxSeconds / 60 / 15) * 15;
    const WINDOW = 10; // increments before and after the current value
    const step = 15;

    // Center the window on the current value, clamped to valid range
    let start = value - WINDOW * step;
    let end = value + WINDOW * step;

    // Slide the window if it would go out of bounds
    if (start < minMinutes) {
      end = Math.min(maxMinutes, end + (minMinutes - start));
      start = minMinutes;
    }
    if (end > maxMinutes) {
      start = Math.max(minMinutes, start - (end - maxMinutes));
      end = maxMinutes;
    }

    const opts: Array<{ minutes: number; label: string }> = [];
    for (let mins = start; mins <= end; mins += step) {
      opts.push({ minutes: mins, label: formatDuration(mins * 60) });
    }
    return opts;
  }, [minSeconds, maxSeconds, value]);

  return (
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={inputVariants({ className })}
    >
      {options.map((opt) => (
        <option key={opt.minutes} value={opt.minutes}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
