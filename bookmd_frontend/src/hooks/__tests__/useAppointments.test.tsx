import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { appointmentKeys } from "@/hooks/useAppointments";

// ---------------------------------------------------------------------------
// Mock the generated SDK
// ---------------------------------------------------------------------------
const mockListAppointments = vi.fn();

vi.mock("@/generated/sdk.gen", () => ({
  listAppointments: (...args: unknown[]) => mockListAppointments(...args),
  getAppointment: vi.fn(),
  createAppointment: vi.fn(),
  cancelAppointment: vi.fn(),
  confirmAppointment: vi.fn(),
  rescheduleAppointment: vi.fn(),
  undoAppointmentEvent: vi.fn(),
  listProviderAvailability: vi.fn(),
}));

vi.mock("@/generated/client.gen", () => ({
  client: {},
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

// ---------------------------------------------------------------------------
// appointmentKeys
// ---------------------------------------------------------------------------
describe("appointmentKeys", () => {
  it("returns correct 'all' key", () => {
    expect(appointmentKeys.all).toEqual(["appointments"]);
  });

  it("returns correct 'lists' key", () => {
    expect(appointmentKeys.lists()).toEqual(["appointments", "list"]);
  });

  it("returns correct 'list' key with filters", () => {
    const key = appointmentKeys.list({ status: "CONFIRMED" });
    expect(key).toEqual(["appointments", "list", { status: "CONFIRMED" }]);
  });

  it("returns correct 'details' key", () => {
    expect(appointmentKeys.details()).toEqual(["appointments", "detail"]);
  });

  it("returns correct 'detail' key with ID", () => {
    const key = appointmentKeys.detail("appt_123");
    expect(key).toEqual(["appointments", "detail", "appt_123"]);
  });

  it("includes all filter params in list key", () => {
    const key = appointmentKeys.list({
      status: "CONFIRMED",
      patient_id: "user_p1",
      limit: 50,
    });
    expect(key).toEqual([
      "appointments",
      "list",
      { status: "CONFIRMED", patient_id: "user_p1", limit: 50 },
    ]);
  });
});

// ---------------------------------------------------------------------------
// fetchAllPages pagination
// ---------------------------------------------------------------------------
describe("fetchAllPages (via useAppointments)", () => {
  beforeEach(() => {
    mockListAppointments.mockReset();
  });

  it("fetches a single page when has_more is false", async () => {
    // We need to import the hook dynamically so the mock is in place
    const { useAppointments } = await import("@/hooks/useAppointments");

    mockListAppointments.mockResolvedValueOnce({
      data: {
        data: [{ id: "appt_1", status: "CONFIRMED" }],
        pagination: { next_cursor: null, has_more: false, limit: 100 },
      },
    });

    const qc = makeQueryClient();
    const wrapper = createWrapper(qc);

    const { result } = renderHook(
      () => useAppointments({ status: "CONFIRMED" }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockListAppointments).toHaveBeenCalledTimes(1);
    expect(result.current.data?.data).toHaveLength(1);
    expect(result.current.data?.data[0]?.id).toBe("appt_1");
  });

  it("paginates through multiple pages", async () => {
    const { useAppointments } = await import("@/hooks/useAppointments");

    mockListAppointments
      .mockResolvedValueOnce({
        data: {
          data: [{ id: "appt_1" }, { id: "appt_2" }],
          pagination: {
            next_cursor: "cursor_page2",
            has_more: true,
            limit: 100,
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: [{ id: "appt_3" }],
          pagination: { next_cursor: null, has_more: false, limit: 100 },
        },
      });

    const qc = makeQueryClient();
    const wrapper = createWrapper(qc);

    const { result } = renderHook(
      () => useAppointments({ status: "CONFIRMED" }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockListAppointments).toHaveBeenCalledTimes(2);
    expect(result.current.data?.data).toHaveLength(3);
    expect(result.current.data?.data.map((a: { id: string }) => a.id)).toEqual([
      "appt_1",
      "appt_2",
      "appt_3",
    ]);
  });

  it("stops after MAX_PAGES (50) even if has_more is true", async () => {
    const { useAppointments } = await import("@/hooks/useAppointments");

    // Always return has_more: true with next cursor
    mockListAppointments.mockImplementation(() =>
      Promise.resolve({
        data: {
          data: [{ id: "appt_loop" }],
          pagination: {
            next_cursor: "next_cursor",
            has_more: true,
            limit: 100,
          },
        },
      }),
    );

    const qc = makeQueryClient();
    const wrapper = createWrapper(qc);

    const { result } = renderHook(
      () => useAppointments({ status: "CONFIRMED" }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    // Should call exactly 50 times (MAX_PAGES) then stop
    expect(mockListAppointments).toHaveBeenCalledTimes(50);
    // Each page returns 1 item, so 50 total
    expect(result.current.data?.data).toHaveLength(50);
  });
});
