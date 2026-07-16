import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { client } from "@/generated/client.gen";
import {
  listAppointments,
  getAppointment,
  createAppointment,
  cancelAppointment,
  confirmAppointment,
  rescheduleAppointment,
  undoAppointmentEvent,
  listProviderAvailability,
} from "@/generated/sdk.gen";
import type {
  Appointment,
  AvailabilitySlot,
  DeferredResponse,
} from "@/generated/types.gen";
import { requireData } from "@/lib/api-helpers";

export type { DeferredResponse, AvailabilitySlot };

export const appointmentKeys = {
  all: ["appointments"] as const,
  lists: () => [...appointmentKeys.all, "list"] as const,
  list: (f: AppointmentQuery) => [...appointmentKeys.lists(), f] as const,
  details: () => [...appointmentKeys.all, "detail"] as const,
  detail: (id: string) => [...appointmentKeys.details(), id] as const,
};

type PagedData = {
  data: Appointment[];
  pagination: { next_cursor: string | null; has_more: boolean; limit: number };
};

/** Query parameters accepted by the list-appointments endpoint */
type AppointmentQuery = {
  status?: string;
  patient_id?: string;
  provider_id?: string;
  cursor?: string;
  limit?: number;
  projected?: boolean;
};

const MAX_PAGES = 50; // safety limit: ~5,000 appointments at limit=100

async function fetchAllPages(f: AppointmentQuery): Promise<PagedData> {
  const all: Appointment[] = [];
  let cursor: string | undefined;
  let pageCount = 0;
  do {
    if (pageCount++ >= MAX_PAGES) break;
    const r = await listAppointments({
      client,
      query: { ...f, limit: 100, cursor },
    });
    const page = r.data as PagedData | undefined;
    if (page?.data) all.push(...page.data);
    cursor = page?.pagination.next_cursor ?? undefined;
    if (!page?.pagination.has_more) break;
  } while (cursor);
  return {
    data: all,
    pagination: { next_cursor: null, has_more: false, limit: all.length },
  };
}

export function useAppointments(f: AppointmentQuery) {
  return useQuery({
    queryKey: appointmentKeys.list(f),
    queryFn: () => fetchAllPages(f),
  });
}

export function useAppointment(id: string, projected?: boolean) {
  return useQuery({
    queryKey: appointmentKeys.detail(id),
    queryFn: () =>
      requireData<Appointment>(
        getAppointment({
          client,
          path: { id },
          query: projected !== undefined ? { projected } : undefined,
        }),
      ),
    enabled: !!id,
  });
}

export function useCreateAppointment(providerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      start_date_time_s: number;
      end_date_time_s: number;
    }) =>
      requireData<DeferredResponse>(
        createAppointment({
          client,
          path: { provider_id: providerId },
          body,
          headers: { "Idempotency-Key": crypto.randomUUID() },
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: appointmentKeys.lists() });
      qc.invalidateQueries({ queryKey: ["provider-availability"] });
    },
  });
}

export function useCancelAppointment(appointmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body?: { reason?: string }) =>
      requireData<DeferredResponse>(
        cancelAppointment({
          client,
          path: { id: appointmentId },
          body: body ?? {},
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

export function useConfirmAppointment(appointmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requireData<DeferredResponse>(
        confirmAppointment({ client, path: { id: appointmentId } }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

export function useRescheduleAppointment(appointmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      start_date_time_s: number;
      end_date_time_s: number;
    }) =>
      requireData<DeferredResponse>(
        rescheduleAppointment({ client, path: { id: appointmentId }, body }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

export function useUndoAppointment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (appointmentId: string) =>
      undoAppointmentEvent({ client, path: { id: appointmentId } }).then(
        () => undefined,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

export function useProviderAvailability(
  providerId: string,
  opts: {
    start_date_time_s: number;
    end_date_time_s: number;
    cursor?: string;
    limit?: number;
  },
) {
  return useQuery({
    queryKey: ["provider-availability", providerId, opts],
    queryFn: () =>
      listProviderAvailability({
        client,
        path: { provider_id: providerId },
        query: opts,
      }).then((r) => r.data),
    enabled: !!providerId && !!opts.start_date_time_s && !!opts.end_date_time_s,
  });
}
