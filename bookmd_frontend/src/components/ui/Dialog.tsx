import * as React from "react";
import { Dialog } from "@base-ui/react/dialog";
import { cn } from "@/lib/variants";

// ---------------------------------------------------------------------------
// Dialog.Root — thin wrapper, passes through all props
// ---------------------------------------------------------------------------

function DialogRoot(props: React.ComponentProps<typeof Dialog.Root>) {
  return <Dialog.Root {...props} />;
}

// ---------------------------------------------------------------------------
// Dialog.Trigger — passes through; styling comes from consumer (usually Button)
// ---------------------------------------------------------------------------

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof Dialog.Trigger>) {
  return <Dialog.Trigger {...props} />;
}

// ---------------------------------------------------------------------------
// Dialog.Backdrop — semi-transparent overlay
// ---------------------------------------------------------------------------

interface DialogBackdropProps extends Omit<
  React.ComponentProps<typeof Dialog.Backdrop>,
  "className"
> {
  className?: string;
}

const DialogBackdrop = React.forwardRef<HTMLDivElement, DialogBackdropProps>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function DialogBackdropImpl({ className, ...props }, ref) {
    return (
      <Dialog.Backdrop
        ref={ref}
        className={cn("fixed inset-0 bg-black/50", className)}
        {...props}
      />
    );
  },
);

// ---------------------------------------------------------------------------
// Dialog.Popup — the modal content panel
// ---------------------------------------------------------------------------

interface DialogPopupProps extends Omit<
  React.ComponentProps<typeof Dialog.Popup>,
  "className"
> {
  className?: string;
}

const DialogPopup = React.forwardRef<HTMLDivElement, DialogPopupProps>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function DialogPopupImpl({ className, ...props }, ref) {
    return (
      <Dialog.Popup
        ref={ref}
        className={cn(
          "fixed left-1/2 top-1/2 z-50 mx-4 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white dark:bg-gray-950 p-6 shadow-xl",
          className,
        )}
        {...props}
      />
    );
  },
);

// ---------------------------------------------------------------------------
// Dialog.Title — styled heading
// ---------------------------------------------------------------------------

interface DialogTitleProps extends Omit<
  React.ComponentProps<typeof Dialog.Title>,
  "className"
> {
  className?: string;
}

const DialogTitle = React.forwardRef<HTMLHeadingElement, DialogTitleProps>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function DialogTitleImpl({ className, ...props }, ref) {
    return (
      <Dialog.Title
        ref={ref}
        className={cn(
          "text-lg font-semibold text-gray-900 dark:text-gray-100",
          className,
        )}
        {...props}
      />
    );
  },
);

// ---------------------------------------------------------------------------
// Dialog.Description — styled helper text
// ---------------------------------------------------------------------------

interface DialogDescriptionProps extends Omit<
  React.ComponentProps<typeof Dialog.Description>,
  "className"
> {
  className?: string;
}

const DialogDescription = React.forwardRef<
  HTMLParagraphElement,
  DialogDescriptionProps
>(
  // eslint-disable-next-line prefer-arrow-callback -- named function required for react/display-name
  function DialogDescriptionImpl({ className, ...props }, ref) {
    return (
      <Dialog.Description
        ref={ref}
        className={cn(
          "mt-1 text-sm text-gray-500 dark:text-gray-400",
          className,
        )}
        {...props}
      />
    );
  },
);

// ---------------------------------------------------------------------------
// Dialog.Close — passes through; styling comes from consumer (usually Button)
// ---------------------------------------------------------------------------

function DialogClose({ ...props }: React.ComponentProps<typeof Dialog.Close>) {
  return <Dialog.Close {...props} />;
}

// ---------------------------------------------------------------------------
// Compound export matching Base UI Dialog namespace
// ---------------------------------------------------------------------------

export {
  DialogRoot as Root,
  DialogTrigger as Trigger,
  DialogPopup as Popup,
  DialogBackdrop as Backdrop,
  DialogTitle as Title,
  DialogDescription as Description,
  DialogClose as Close,
};

// Re-export Base UI parts we don't wrap (Portal, Viewport)
export { Dialog } from "@base-ui/react/dialog";
