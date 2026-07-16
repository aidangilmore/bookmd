import * as React from "react";
import { cn } from "@/lib/variants";
import { Button } from "@/components/ui/Button";

interface EmptyStateProps {
  /** Decorative icon (should use aria-hidden) */
  icon?: React.ReactNode;
  message: string;
  /** Optional call-to-action button */
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

export function EmptyState({
  icon,
  message,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 p-12 text-center",
        className,
      )}
    >
      {icon && <div aria-hidden="true">{icon}</div>}
      <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
        {message}
      </p>
      {action && (
        <Button
          variant="primary"
          size="sm"
          onClick={action.onClick}
          className="mt-4"
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
