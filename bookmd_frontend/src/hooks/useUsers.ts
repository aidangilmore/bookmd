import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { client } from "@/generated/client.gen";
import {
  listUsers,
  getUser,
  getCurrentUser,
  createUser,
  updateCurrentUser,
} from "@/generated/sdk.gen";
import type { CreateUserRequest, User } from "@/generated/types.gen";
import { DEFAULT_PAGE_LIMIT } from "@/lib/constants";
import { requireData } from "@/lib/api-helpers";

export type { User };

export function useUsers(opts: {
  user_type?: string;
  cursor?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["users", opts],
    queryFn: () =>
      listUsers({
        client,
        query: {
          acknowledge_unsafe: "true",
          user_type: opts.user_type,
          cursor: opts.cursor,
          limit: opts.limit ?? DEFAULT_PAGE_LIMIT,
        },
      }).then((r) => r.data),
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: ["user", id],
    queryFn: () => requireData<User>(getUser({ client, path: { id } })),
    enabled: !!id,
  });
}

export function useCurrentUser() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => requireData<User>(getCurrentUser({ client })),
    staleTime: 60_000,
  });
}

export function useUpdateCurrentUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      timezone?: string;
      first_name?: string;
      last_name?: string;
      date_of_birth?: string;
    }) => requireData<User>(updateCurrentUser({ client, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateUserRequest) =>
      requireData<User>(
        createUser({
          client,
          body,
          headers: { "Idempotency-Key": crypto.randomUUID() },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
}
