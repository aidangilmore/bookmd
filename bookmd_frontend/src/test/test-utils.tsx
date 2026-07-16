import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  render,
  renderHook,
  type RenderOptions,
  type RenderHookOptions,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext, type AuthState } from "@/providers/auth-context";
import {
  UndoToastContext,
  type UndoToastContextValue,
} from "@/hooks/useUndoToast";

// ---------------------------------------------------------------------------
// Default no-op stubs for providers
// ---------------------------------------------------------------------------

const noop = () => {
  /* no-op */
};
const asyncNoop = async () => {
  /* no-op */
};

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Default provider values
// ---------------------------------------------------------------------------

export function createMockAuthState(overrides?: Partial<AuthState>): AuthState {
  return {
    token: "test-token",
    user: {
      id: "user_test123",
      email_address: "test@example.com",
      first_name: "Test",
      last_name: "User",
      user_type: "PATIENT",
      timezone: "America/New_York",
      organization_id: "org_test456",
      created_at_ns: 1700000000,
      date_of_birth: "1990-01-01",
      last_login_ns: 1700000000,
    },
    isAuthenticated: true,
    isLoading: false,
    login: asyncNoop,
    loginWithUserId: asyncNoop,
    logout: asyncNoop,
    ...overrides,
  };
}

export function createMockUndoToastValue(
  overrides?: Partial<UndoToastContextValue>,
): UndoToastContextValue {
  return {
    currentToast: null,
    showToast: noop,
    undo: asyncNoop,
    dismissToast: noop,
    isUndoing: false,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Test wrapper factory
// ---------------------------------------------------------------------------

interface WrapperOptions {
  auth?: Partial<AuthState>;
  undoToast?: Partial<UndoToastContextValue>;
  queryClient?: QueryClient;
}

export function createWrapper(opts: WrapperOptions = {}) {
  const authValue = createMockAuthState(opts.auth);
  const undoToastValue = createMockUndoToastValue(opts.undoToast);
  const qc = opts.queryClient ?? makeQueryClient();

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AuthContext.Provider value={authValue}>
        <QueryClientProvider client={qc}>
          <UndoToastContext.Provider value={undoToastValue}>
            {children}
          </UndoToastContext.Provider>
        </QueryClientProvider>
      </AuthContext.Provider>
    );
  };
}

// ---------------------------------------------------------------------------
// Custom render / renderHook with providers
// ---------------------------------------------------------------------------

type CustomRenderOptions = Omit<RenderOptions, "wrapper"> & WrapperOptions;

export function renderWithProviders(
  ui: ReactNode,
  options: CustomRenderOptions = {},
) {
  const { auth, undoToast, queryClient, ...renderOptions } = options;
  const wrapper = createWrapper({ auth, undoToast, queryClient });
  return { ...render(ui, { wrapper, ...renderOptions }) };
}

type CustomRenderHookOptions<Props> = Omit<
  RenderHookOptions<Props>,
  "wrapper"
> &
  WrapperOptions;

export function renderHookWithProviders<Result, Props>(
  hook: (initialProps: Props) => Result,
  options: CustomRenderHookOptions<Props> = {},
) {
  const { auth, undoToast, queryClient, ...hookOptions } = options;
  const wrapper = createWrapper({ auth, undoToast, queryClient });
  return renderHook(hook, { wrapper, ...hookOptions });
}

// ---------------------------------------------------------------------------
// Test data factories
// ---------------------------------------------------------------------------

export function createMockAppointment(overrides?: Record<string, unknown>) {
  return {
    id: "appt_1234567890",
    patient_id: "user_patient123",
    provider_id: "user_provider456",
    status: "PENDING_PROVIDER",
    start_date_time_s: 1700000000,
    end_date_time_s: 1700003600,
    created_at_ns: 1700000000,
    updated_at_ns: 1700000100,
    in_flight_event: null,
    ...overrides,
  };
}

export function createMockUser(overrides?: Record<string, unknown>) {
  return {
    id: "user_test123",
    email_address: "test@example.com",
    first_name: "Test",
    last_name: "User",
    user_type: "PATIENT" as const,
    timezone: "America/New_York",
    organization_id: "org_test456",
    created_at_ns: 1700000000,
    date_of_birth: "1990-01-01",
    last_login_ns: 1700000000,
    ...overrides,
  };
}
