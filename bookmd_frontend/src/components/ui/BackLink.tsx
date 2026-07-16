import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/variants";

interface BackLinkProps extends Omit<
  React.ComponentProps<typeof Link>,
  "className"
> {
  className?: string;
  /** Accessible label, defaults to "Go back" */
  label?: string;
}

export function BackLink({
  className,
  label = "Go back",
  children,
  ...props
}: BackLinkProps) {
  return (
    <Link
      aria-label={label}
      className={cn(
        "inline-flex items-center text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 transition-colors",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <span aria-hidden="true" className="mr-1">
            &larr;
          </span>
          {label}
        </>
      )}
    </Link>
  );
}
