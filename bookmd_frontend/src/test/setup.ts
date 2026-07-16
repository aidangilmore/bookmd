import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// ---------------------------------------------------------------------------
// Mock next/navigation
// ---------------------------------------------------------------------------
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Mock js-cookie
// ---------------------------------------------------------------------------
vi.mock("js-cookie", () => {
  const store = new Map<string, string>();
  return {
    default: {
      get: vi.fn((key: string) => store.get(key) ?? null),
      set: vi.fn((key: string, value: string) => {
        store.set(key, value);
        return undefined;
      }),
      remove: vi.fn((key: string) => {
        store.delete(key);
      }),
    },
    __store: store, // expose for test manipulation
  };
});

// ---------------------------------------------------------------------------
// Mock sonner toast
// ---------------------------------------------------------------------------
vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
  Toaster: () => null,
}));

// ---------------------------------------------------------------------------
// Suppress specific console errors during tests
// ---------------------------------------------------------------------------
const originalError = console.error;
console.error = (...args: unknown[]) => {
  // Suppress React act() warnings in test output
  if (
    typeof args[0] === "string" &&
    args[0].includes("inside a test was not wrapped in act")
  ) {
    return;
  }
  originalError.call(console, ...args);
};
