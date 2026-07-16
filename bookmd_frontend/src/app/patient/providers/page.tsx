"use client";

import { useProviders } from "@/hooks/useProviders";
import { ProviderList } from "@/components/providers/ProviderList";
import { Skeleton } from "@/components/ui/Skeleton";

export default function ProvidersPage() {
  const { data, isLoading } = useProviders({ limit: 50 });

  return (
    <div>
      <h1 className="mt-2 text-2xl font-bold text-gray-900 dark:text-gray-100">
        Find a Provider
      </h1>

      <div className="mt-6">
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        ) : (
          <ProviderList providers={data?.data ?? []} />
        )}
      </div>
    </div>
  );
}
