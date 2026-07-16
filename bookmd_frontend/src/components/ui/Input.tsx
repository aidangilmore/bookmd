import * as React from "react";
import { Input as BaseInput } from "@base-ui/react/input";
import { inputVariants, cn } from "@/lib/variants";

interface InputProps extends Omit<
  React.ComponentProps<typeof BaseInput>,
  "className"
> {
  className?: string;
  error?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function InputComponent({ className, error, ...props }, forwardedRef) {
    return (
      <BaseInput
        ref={forwardedRef}
        className={cn(inputVariants({ error }), className)}
        {...props}
      />
    );
  },
);
