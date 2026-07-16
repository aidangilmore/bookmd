"use client";

import { useConfirmAppointment } from "@/hooks/useAppointments";
import { useDeferredAction } from "@/hooks/useDeferredAction";
import { Button } from "@/components/ui/Button";

interface ConfirmAppointmentButtonProps {
  appointmentId: string;
  userRole: "PATIENT" | "PROVIDER";
  onConfirmed?: () => void;
}

export function ConfirmAppointmentButton({
  appointmentId,
  userRole,
  onConfirmed,
}: ConfirmAppointmentButtonProps) {
  const confirmMutation = useConfirmAppointment(appointmentId);
  const { wrapDeferred } = useDeferredAction();

  const handleConfirm = async () => {
    try {
      await wrapDeferred(
        () => confirmMutation.mutateAsync(),
        "Appointment confirmed",
      );
      onConfirmed?.();
    } catch {
      // Error handled by TanStack Query
    }
  };

  const label =
    userRole === "PROVIDER" ? "Confirm Request" : "Accept Reschedule";
  const isPending = confirmMutation.isPending;

  return (
    <Button
      variant="primary"
      onClick={handleConfirm}
      disabled={isPending}
      aria-busy={isPending}
    >
      {isPending ? "Confirming…" : label}
    </Button>
  );
}
