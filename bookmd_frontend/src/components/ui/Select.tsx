import * as React from "react";
import { Select } from "@base-ui/react/select";
import { inputVariants, cn } from "@/lib/variants";

// ---------------------------------------------------------------------------
// Select.Root — thin wrapper, passes through all props
// ---------------------------------------------------------------------------

function SelectRoot({ ...props }: React.ComponentProps<typeof Select.Root>) {
  return <Select.Root {...props} />;
}

// ---------------------------------------------------------------------------
// Select.Trigger — styled trigger button matching our input variants
// ---------------------------------------------------------------------------

interface SelectTriggerProps extends Omit<
  React.ComponentProps<typeof Select.Trigger>,
  "className"
> {
  className?: string;
  placeholder?: string;
}

const SelectTrigger = React.forwardRef<HTMLButtonElement, SelectTriggerProps>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function SelectTriggerComponent(
    { className, placeholder, children, ...props },
    ref,
  ) {
    return (
      <Select.Trigger
        ref={ref}
        className={cn(
          inputVariants(),
          "flex items-center justify-between text-left",
          className,
        )}
        {...props}
      >
        {children ?? (
          <Select.Value
            placeholder={placeholder}
            className="text-gray-900 dark:text-gray-100"
          />
        )}
      </Select.Trigger>
    );
  },
);

// ---------------------------------------------------------------------------
// Select.Item — styled list item option
// ---------------------------------------------------------------------------

interface SelectItemProps extends Omit<
  React.ComponentProps<typeof Select.Item>,
  "className"
> {
  className?: string;
}

const SelectItem = React.forwardRef<HTMLDivElement, SelectItemProps>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function SelectItemComponent({ className, ...props }, ref) {
    return (
      <Select.Item
        ref={ref}
        className={cn(
          "cursor-pointer rounded px-3 py-2 text-sm text-gray-900 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 hover:outline-none focus-visible:bg-gray-100 focus-visible:outline-none data-[highlighted]:bg-gray-100",
          className,
        )}
        {...props}
      />
    );
  },
);

// ---------------------------------------------------------------------------
// Compound export matching Base UI Select namespace
// ---------------------------------------------------------------------------

export { SelectRoot as Root, SelectTrigger as Trigger, SelectItem as Item };

// Re-export Base UI parts we don't wrap so consumers can use them directly
export { Select } from "@base-ui/react/select";
