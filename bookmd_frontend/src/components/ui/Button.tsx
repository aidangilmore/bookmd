import * as React from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import { buttonVariants, cn, type ButtonVariants } from "@/lib/variants";

interface ButtonProps
  extends
    Omit<React.ComponentProps<typeof BaseButton>, "className">,
    ButtonVariants {
  className?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function ButtonComponent(
    { variant = "primary", size = "md", className, disabled, ...props },
    forwardedRef,
  ) {
    return (
      <BaseButton
        ref={forwardedRef}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled}
        {...props}
      />
    );
  },
);
