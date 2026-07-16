import * as React from "react";
import { cn } from "@/lib/variants";

interface SpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  /** Accessible label for screen readers. Defaults to "Loading". */
  label?: string;
}

export function Spinner({
  className,
  label = "Loading",
  ...props
}: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("flex items-center justify-center", className)}
      {...props}
    >
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
