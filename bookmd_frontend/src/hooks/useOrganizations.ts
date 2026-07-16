import { useMutation, useQueryClient } from "@tanstack/react-query";
import { client } from "@/generated/client.gen";
import { createOrganization } from "@/generated/sdk.gen";
import type { Organization } from "@/generated/types.gen";
import { requireData } from "@/lib/api-helpers";

export { type Organization };

export function useCreateOrganization() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string }) =>
      requireData<Organization>(
        createOrganization({
          client,
          body,
          headers: { "Idempotency-Key": crypto.randomUUID() },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["organizations"] }),
  });
}
