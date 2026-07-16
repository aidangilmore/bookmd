import { cva, type VariantProps } from "class-variance-authority";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary-600 text-white hover:bg-primary-700",
        secondary:
          "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700",
        danger: "bg-danger-600 text-white hover:bg-danger-700",
        ghost:
          "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
  {
    variants: {
      variant: {
        pending_provider:
          "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
        pending_patient:
          "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
        confirmed:
          "bg-success-100 text-success-700 dark:bg-success-900/40 dark:text-success-300",
        cancelled:
          "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
        patient:
          "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
        provider:
          "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
      },
    },
  },
);

export const cardVariants = cva(
  "rounded-lg border bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900",
  {
    variants: {
      padding: {
        none: "",
        sm: "p-3",
        md: "p-4",
        lg: "p-6",
      },
    },
    defaultVariants: {
      padding: "md",
    },
  },
);

export const inputVariants = cva(
  "block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500 dark:disabled:bg-gray-800 dark:disabled:text-gray-500",
  {
    variants: {
      error: {
        true: "border-danger-500 focus:border-danger-500 focus:ring-danger-500",
      },
    },
  },
);

export const labelVariants = cva(
  "block text-sm font-medium text-gray-700 dark:text-gray-300",
  {
    variants: {
      required: {
        true: "after:ml-0.5 after:text-danger-500 after:content-['*']",
      },
    },
  },
);

/** Type-safe badge variant from an appointment status string */
export type BadgeVariant =
  | "pending_provider"
  | "pending_patient"
  | "confirmed"
  | "cancelled"
  | "patient"
  | "provider";

const STATUS_TO_BADGE: Record<string, BadgeVariant> = {
  PENDING_PROVIDER: "pending_provider",
  PENDING_PATIENT: "pending_patient",
  CONFIRMED: "confirmed",
  CANCELLED: "cancelled",
};

export function appointmentStatusToBadgeVariant(status: string): BadgeVariant {
  return STATUS_TO_BADGE[status] ?? "cancelled";
}

export function roleToBadgeVariant(role: string): BadgeVariant {
  return role === "PATIENT" ? "patient" : "provider";
}

// ---------------------------------------------------------------------------
// Shared status-label maps — single source of truth for appointment status display
// ---------------------------------------------------------------------------

/** Human-readable labels for appointment statuses, keyed by role. */
export const STATUS_LABELS: Record<
  string,
  Record<"PATIENT" | "PROVIDER", string>
> = {
  PENDING_PROVIDER: {
    PATIENT: "Awaiting Confirmation",
    PROVIDER: "Action Required",
  },
  PENDING_PATIENT: { PATIENT: "Action Required", PROVIDER: "Pending" },
  CONFIRMED: { PATIENT: "Confirmed", PROVIDER: "Confirmed" },
  CANCELLED: { PATIENT: "Cancelled", PROVIDER: "Cancelled" },
};

/** Return a human-readable label for the given status and role. */
export function statusLabel(
  status: string,
  role: "PATIENT" | "PROVIDER",
): string {
  return STATUS_LABELS[status]?.[role] ?? status.replace(/_/g, " ");
}
