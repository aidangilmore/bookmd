"use client";

import { useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import type { Temporal } from "temporal-polyfill";
import { useProvider } from "@/hooks/useProviders";
import { ProviderCalendar } from "@/components/providers/ProviderCalendar";
import { CreateAppointmentPopup } from "@/components/booking/CreateAppointmentPopup";
import { Button } from "@/components/ui/Button";
import { BackLink } from "@/components/ui/BackLink";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDuration } from "@/lib/temporal-utils";

interface SlotSelection {
  start: Temporal.ZonedDateTime;
  end: Temporal.ZonedDateTime;
  draftEventId: string;
}

export default function ProviderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const providerId = params?.id as string;
  const { data: provider, isLoading } = useProvider(providerId);
  const [selectedSlot, setSelectedSlot] = useState<SlotSelection | null>(null);
  const cleanupRef = useRef<((eventId: string) => void) | null>(null);

  const handleSlotSelect = useCallback(
    (
      start: Temporal.ZonedDateTime,
      end: Temporal.ZonedDateTime,
      draftEventId: string,
    ) => {
      cleanupRef.current?.(draftEventId);
      setSelectedSlot({ start, end, draftEventId });
    },
    [],
  );

  const handlePopupClose = useCallback(() => {
    setSelectedSlot(null);
  }, []);

  const handleDraftCleanup = useCallback(
    (cleanup: (eventId: string) => void) => {
      cleanupRef.current = cleanup;
    },
    [],
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[600px]" />
      </div>
    );
  }

  if (!provider) {
    return (
      <div className="flex flex-col items-center py-12">
        <p className="text-gray-500 dark:text-gray-400 dark:text-gray-500">
          Provider not found.
        </p>
        <BackLink href="/patient/providers" className="mt-4">
          ← Back to providers
        </BackLink>
      </div>
    );
  }

  return (
    <div>
      <BackLink href="/patient/providers">← Back to providers</BackLink>
      <div className="mt-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
              {provider.first_name} {provider.last_name}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
              {provider.timezone}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
              {formatDuration(provider.min_appointment_duration_s)} –{" "}
              {formatDuration(provider.max_appointment_duration_s)} appointments
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => router.push(`/patient/providers/${providerId}/book`)}
          >
            Add Appointment
          </Button>
        </div>
      </div>
      <div className="mt-6">
        <p className="mb-3 hidden text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500 sm:block">
          Drag on an empty time slot to book an appointment. Grey blocks show
          already-booked slots.
        </p>
        <ProviderCalendar
          providerId={providerId}
          providerTimezone={provider.timezone}
          onSlotSelect={handleSlotSelect}
          onDraftCleanup={handleDraftCleanup}
        />
      </div>
      {selectedSlot && provider && (
        <CreateAppointmentPopup
          providerId={providerId}
          minDurationS={provider.min_appointment_duration_s}
          maxDurationS={provider.max_appointment_duration_s}
          startZdt={selectedSlot.start}
          endZdt={selectedSlot.end}
          onClose={handlePopupClose}
        />
      )}
    </div>
  );
}
