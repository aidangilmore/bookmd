import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  UndoToastContext,
  useUndoToastManager,
  type UndoToastState,
} from "@/hooks/useUndoToast";
import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// Mock useUndoAppointment
// ---------------------------------------------------------------------------
const mockMutateAsync = vi.fn();
const mockUseUndoAppointment = vi.fn(() => ({
  mutateAsync: mockMutateAsync,
  isPending: false,
}));

vi.mock("@/hooks/useAppointments", () => ({
  useUndoAppointment: () => mockUseUndoAppointment(),
}));

// ---------------------------------------------------------------------------
// Mock Temporal.Now.instant() for deterministic timer tests
// ---------------------------------------------------------------------------
vi.mock("temporal-polyfill", async () => {
  const actual = await vi.importActual("temporal-polyfill");
  return { ...actual };
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeToastState(overrides?: Partial<UndoToastState>): UndoToastState {
  return {
    appointmentId: "appt_test123",
    actionDescription: "Appointment created",
    undoWindowExpiresAtNs: 1_000_000_000_000, // far future
    ...overrides,
  };
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <UndoToastProvider>{children}</UndoToastProvider>
      </QueryClientProvider>
    );
  };
}

// Separate inner provider so useUndoToastManager is inside UndoToastContext
function UndoToastProvider({ children }: { children: ReactNode }) {
  const manager = useUndoToastManager();
  return (
    <UndoToastContext.Provider value={manager}>
      {children}
    </UndoToastContext.Provider>
  );
}

function renderUseUndoToastManager(queryClient?: QueryClient) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  const wrapper = createWrapper(qc);
  const result = renderHook(() => useUndoToastManager(), { wrapper });
  return { ...result, queryClient: qc };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("useUndoToastManager", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockMutateAsync.mockReset();
    mockUseUndoAppointment.mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("showToast", () => {
    it("sets currentToast when showToast is called", () => {
      const { result } = renderUseUndoToastManager();

      act(() => {
        result.current.showToast(makeToastState());
      });

      expect(result.current.currentToast).not.toBeNull();
      expect(result.current.currentToast?.appointmentId).toBe("appt_test123");
      expect(result.current.currentToast?.actionDescription).toBe(
        "Appointment created",
      );
    });

    it("replaces existing toast when showToast is called again", () => {
      const { result } = renderUseUndoToastManager();

      act(() => {
        result.current.showToast(makeToastState({ appointmentId: "first" }));
      });

      act(() => {
        result.current.showToast(makeToastState({ appointmentId: "second" }));
      });

      expect(result.current.currentToast?.appointmentId).toBe("second");
    });
  });

  describe("dismissToast", () => {
    it("clears currentToast", () => {
      const { result } = renderUseUndoToastManager();

      act(() => {
        result.current.showToast(makeToastState());
      });
      expect(result.current.currentToast).not.toBeNull();

      act(() => {
        result.current.dismissToast();
      });
      expect(result.current.currentToast).toBeNull();
    });
  });

  describe("undo", () => {
    it("calls undoMutation.mutateAsync with appointmentId and dismisses", async () => {
      const { result } = renderUseUndoToastManager();

      act(() => {
        result.current.showToast(
          makeToastState({ appointmentId: "appt_to_undo" }),
        );
      });

      await act(async () => {
        await result.current.undo();
      });

      expect(mockMutateAsync).toHaveBeenCalledWith("appt_to_undo");
      expect(result.current.currentToast).toBeNull();
    });

    it("is a no-op when no toast is showing", async () => {
      const { result } = renderUseUndoToastManager();

      await act(async () => {
        await result.current.undo();
      });

      expect(mockMutateAsync).not.toHaveBeenCalled();
    });
  });

  describe("isUndoing", () => {
    it("reflects mutation pending state", () => {
      mockUseUndoAppointment.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: true,
      });

      const { result } = renderUseUndoToastManager();
      expect(result.current.isUndoing).toBe(true);
    });

    it("is false when mutation is not pending", () => {
      const { result } = renderUseUndoToastManager();
      expect(result.current.isUndoing).toBe(false);
    });
  });

  describe("timer expiry", () => {
    it("auto-dismisses and invalidates queries when timer expires", () => {
      const qc = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      const invalidateSpy = vi.spyOn(qc, "invalidateQueries");
      const { result } = renderUseUndoToastManager(qc);

      // Show a toast that expires in 1 second (1_000_000_000 ns)
      const nowNs = 1_000_000_000_000;
      act(() => {
        result.current.showToast(
          makeToastState({ undoWindowExpiresAtNs: nowNs + 1_000_000_000 }),
        );
      });

      expect(result.current.currentToast).not.toBeNull();

      // Advance past expiry (the timer checks every 500ms)
      act(() => {
        vi.advanceTimersByTime(1500);
      });

      expect(result.current.currentToast).toBeNull();
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ["appointments"] }),
      );
    });
  });
});
