import { useQuery } from "@tanstack/react-query";
import { client } from "@/generated/client.gen";
import { listUsers, getProvider } from "@/generated/sdk.gen";
import { DEFAULT_PAGE_LIMIT } from "@/lib/constants";
import type { User, ProviderInfo } from "@/generated/types.gen";

export type { ProviderInfo };
export type ProviderListItem = Pick<
  User,
  | "id"
  | "first_name"
  | "last_name"
  | "timezone"
  | "organization_id"
  | "email_address"
>;

export function useProviders(opts: { cursor?: string; limit?: number }) {
  return useQuery({
    queryKey: ["providers", opts],
    queryFn: () =>
      listUsers({
        client,
        query: {
          acknowledge_unsafe: "true",
          user_type: "PROVIDER",
          cursor: opts.cursor,
          limit: opts.limit ?? DEFAULT_PAGE_LIMIT,
        },
      }).then((r) => r.data),
  });
}
export function useProvider(id: string) {
  return useQuery({
    queryKey: ["provider", id],
    queryFn: () => getProvider({ client, path: { id } }).then((r) => r.data),
    enabled: !!id,
  });
}
