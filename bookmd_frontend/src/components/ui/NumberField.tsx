import * as React from "react";
import { NumberField } from "@base-ui/react/number-field";
import { inputVariants, cn } from "@/lib/variants";

// ---------------------------------------------------------------------------
// NumberField.Root — passes through all props
// ---------------------------------------------------------------------------

function NumberFieldRoot({
  ...props
}: React.ComponentProps<typeof NumberField.Root>) {
  return <NumberField.Root {...props} />;
}

// ---------------------------------------------------------------------------
// NumberField.Input — styled number input matching our inputVariants
// ---------------------------------------------------------------------------

interface NumberFieldInputProps extends Omit<
  React.ComponentProps<typeof NumberField.Input>,
  "className"
> {
  className?: string;
}

const NumberFieldInput = React.forwardRef<
  HTMLInputElement,
  NumberFieldInputProps
>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function NumberFieldInputComponent({ className, ...props }, ref) {
    return (
      <NumberField.Input
        ref={ref}
        className={cn(inputVariants(), className)}
        {...props}
      />
    );
  },
);

// ---------------------------------------------------------------------------
// Compound export matching Base UI NumberField namespace
// ---------------------------------------------------------------------------

export { NumberFieldRoot as Root, NumberFieldInput as Input };

// Re-export Base UI parts (Group, Increment, Decrement) so consumers can use them
export { NumberField } from "@base-ui/react/number-field";
