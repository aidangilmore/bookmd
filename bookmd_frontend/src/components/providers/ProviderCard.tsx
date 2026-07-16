"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import type { ProviderListItem } from "@/hooks/useProviders";

interface ProviderCardProps {
  provider: ProviderListItem;
}

export function ProviderCard({ provider }: ProviderCardProps) {
  const router = useRouter();

  return (
    <div className="rounded-lg border bg-white dark:bg-gray-950 p-4 shadow-sm dark:shadow-none transition-shadow hover:shadow-md dark:hover:shadow-none">
      <div>
        <p className="font-semibold text-gray-900 dark:text-gray-100">
          {provider.first_name} {provider.last_name}
        </p>
        <p className="text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
          {provider.timezone}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => router.push(`/patient/providers/${provider.id}`)}
        aria-label={`View availability for ${provider.first_name} ${provider.last_name}`}
        className="mt-3"
      >
        View Availability
      </Button>
    </div>
  );
}
