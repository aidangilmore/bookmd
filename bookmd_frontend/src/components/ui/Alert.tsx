import * as React from "react";
import { cn } from "@/lib/variants";

interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Visual style variant */
  variant?: "warning" | "info" | "error" | "success";
  className?: string;
}

const variantStyles: Record<string, string> = {
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  info: "border-blue-200 bg-blue-50 text-blue-800",
  error: "border-danger-200 bg-danger-50 text-danger-800",
  success: "border-success-200 bg-success-50 text-success-800",
};

export function Alert({
  variant = "info",
  className,
  children,
  ...props
}: AlertProps) {
  return (
    <div
      role="alert"
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={cn(
        "rounded-lg border px-4 py-3 text-center text-sm",
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
