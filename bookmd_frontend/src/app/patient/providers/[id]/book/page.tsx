"use client";

import { useParams, useRouter } from "next/navigation";
import { useProvider } from "@/hooks/useProviders";
import { BookAppointmentForm } from "@/components/booking/BookAppointmentForm";
import { BackLink } from "@/components/ui/BackLink";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDuration } from "@/lib/temporal-utils";

export default function BookAppointmentPage() {
  const params = useParams();
  const router = useRouter();
  const providerId = params?.id as string;
  const { data: provider, isLoading } = useProvider(providerId);

  if (isLoading) {
    return <Skeleton className="h-48" />;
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
      <BackLink href={`/patient/providers/${providerId}`}>
        ← Back to availability
      </BackLink>

      <h1 className="mt-3 text-2xl font-bold text-gray-900 dark:text-gray-100">
        Book with {provider.first_name} {provider.last_name}
      </h1>

      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
        {provider.timezone} ·{" "}
        {formatDuration(provider.min_appointment_duration_s)} –{" "}
        {formatDuration(provider.max_appointment_duration_s)} appointments
      </p>

      <div className="mt-6 max-w-md">
        <BookAppointmentForm
          providerId={providerId}
          minDurationS={provider.min_appointment_duration_s}
          maxDurationS={provider.max_appointment_duration_s}
          onCancel={() => router.push(`/patient/providers/${providerId}`)}
        />
      </div>
    </div>
  );
}
