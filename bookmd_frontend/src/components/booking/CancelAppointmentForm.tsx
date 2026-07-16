"use client";

import { useState } from "react";
import { useCancelAppointment } from "@/hooks/useAppointments";
import { useDeferredAction } from "@/hooks/useDeferredAction";
import { Button } from "@/components/ui/Button";
import {
  Root as DialogRoot,
  Trigger as DialogTrigger,
  Popup as DialogPopup,
  Backdrop as DialogBackdrop,
  Title as DialogTitle,
  Description as DialogDescription,
  Close as DialogClose,
} from "@/components/ui/Dialog";
import { Dialog } from "@base-ui/react/dialog";
import { Root as FieldRoot, Label as FieldLabel } from "@/components/ui/Field";
import { Field } from "@base-ui/react/field";
import { inputVariants, cn } from "@/lib/variants";

interface CancelAppointmentFormProps {
  appointmentId: string;
  onCancelled?: () => void;
  onCancel?: () => void;
}

export function CancelAppointmentForm({
  appointmentId,
  onCancelled,
  onCancel,
}: CancelAppointmentFormProps) {
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const cancelMutation = useCancelAppointment(appointmentId);
  const { wrapDeferred } = useDeferredAction();

  const handleCancel = async () => {
    try {
      await wrapDeferred(
        () => cancelMutation.mutateAsync(reason ? { reason } : undefined),
        "Appointment cancelled",
      );
      setOpen(false);
      onCancelled?.();
    } catch {
      // Error handled by TanStack Query
    }
  };

  return (
    <DialogRoot open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button variant="danger">Cancel Appointment</Button>}
      />

      <Dialog.Portal>
        <DialogBackdrop />
        <DialogPopup>
          <DialogTitle>Cancel Appointment</DialogTitle>
          <DialogDescription>
            Are you sure you want to cancel? You can undo within 15 seconds.
          </DialogDescription>

          <FieldRoot className="mt-4">
            <FieldLabel>Reason (optional)</FieldLabel>
            <Field.Control
              className={cn(inputVariants(), "mt-1 h-20 resize-none")}
              placeholder="No longer available…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              render={<textarea />}
            />
          </FieldRoot>

          <div className="mt-4 flex gap-3">
            <Button
              variant="danger"
              onClick={handleCancel}
              disabled={cancelMutation.isPending}
              aria-busy={cancelMutation.isPending}
            >
              {cancelMutation.isPending ? "Cancelling…" : "Yes, Cancel"}
            </Button>
            <DialogClose
              render={
                <Button variant="secondary" onClick={() => onCancel?.()}>
                  Go Back
                </Button>
              }
            />
          </div>
        </DialogPopup>
      </Dialog.Portal>
    </DialogRoot>
  );
}
