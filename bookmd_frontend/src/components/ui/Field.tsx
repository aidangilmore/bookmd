import * as React from "react";
import { Field } from "@base-ui/react/field";
import { labelVariants, cn } from "@/lib/variants";

// ---------------------------------------------------------------------------
// Field.Root — wraps Base UI Field.Root, passes through all props
// ---------------------------------------------------------------------------

function FieldRoot({
  className,
  ...props
}: React.ComponentProps<typeof Field.Root>) {
  return <Field.Root className={className} {...props} />;
}

// ---------------------------------------------------------------------------
// Field.Label — wraps Base UI Field.Label with our labelVariants styling
// ---------------------------------------------------------------------------

interface FieldLabelProps extends Omit<
  React.ComponentProps<typeof Field.Label>,
  "className"
> {
  className?: string;
  required?: boolean;
}

function FieldLabel({
  className,
  required,
  children,
  ...props
}: FieldLabelProps) {
  return (
    <Field.Label
      className={cn(labelVariants({ required }), className)}
      {...props}
    >
      {children}
    </Field.Label>
  );
}

// ---------------------------------------------------------------------------
// Field.Error — wraps Base UI Field.Error with our error styling
// ---------------------------------------------------------------------------

interface FieldErrorProps extends Omit<
  React.ComponentProps<typeof Field.Error>,
  "className"
> {
  className?: string;
}

function FieldError({ className, ...props }: FieldErrorProps) {
  return (
    <Field.Error
      className={cn("mt-1 text-sm text-danger-600", className)}
      {...props}
    />
  );
}

// ---------------------------------------------------------------------------
// Field.Description — wraps Base UI Field.Description with styling
// ---------------------------------------------------------------------------

interface FieldDescriptionProps extends Omit<
  React.ComponentProps<typeof Field.Description>,
  "className"
> {
  className?: string;
}

function FieldDescription({ className, ...props }: FieldDescriptionProps) {
  return (
    <Field.Description
      className={cn("mt-1 text-sm text-gray-500 dark:text-gray-400", className)}
      {...props}
    />
  );
}

// ---------------------------------------------------------------------------
// Compound export matching the Base UI Field.Root / Field.Label / ... pattern
// ---------------------------------------------------------------------------

export {
  FieldRoot as Root,
  FieldLabel as Label,
  FieldError as Error,
  FieldDescription as Description,
};
