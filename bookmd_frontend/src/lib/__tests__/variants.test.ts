import { describe, it, expect } from "vitest";
import {
  cn,
  appointmentStatusToBadgeVariant,
  roleToBadgeVariant,
  statusLabel,
} from "@/lib/variants";

// ---------------------------------------------------------------------------
// appointmentStatusToBadgeVariant
// ---------------------------------------------------------------------------
describe("appointmentStatusToBadgeVariant", () => {
  it("maps PENDING_PROVIDER to pending_provider", () => {
    expect(appointmentStatusToBadgeVariant("PENDING_PROVIDER")).toBe(
      "pending_provider",
    );
  });

  it("maps PENDING_PATIENT to pending_patient", () => {
    expect(appointmentStatusToBadgeVariant("PENDING_PATIENT")).toBe(
      "pending_patient",
    );
  });

  it("maps CONFIRMED to confirmed", () => {
    expect(appointmentStatusToBadgeVariant("CONFIRMED")).toBe("confirmed");
  });

  it("maps CANCELLED to cancelled", () => {
    expect(appointmentStatusToBadgeVariant("CANCELLED")).toBe("cancelled");
  });

  it("falls back to cancelled for unknown status", () => {
    expect(appointmentStatusToBadgeVariant("UNKNOWN_STATUS")).toBe("cancelled");
  });

  it("falls back to cancelled for empty string", () => {
    expect(appointmentStatusToBadgeVariant("")).toBe("cancelled");
  });
});

// ---------------------------------------------------------------------------
// roleToBadgeVariant
// ---------------------------------------------------------------------------
describe("roleToBadgeVariant", () => {
  it("maps PATIENT to patient", () => {
    expect(roleToBadgeVariant("PATIENT")).toBe("patient");
  });

  it("maps PROVIDER to provider", () => {
    expect(roleToBadgeVariant("PROVIDER")).toBe("provider");
  });

  it("defaults to provider for unknown roles", () => {
    expect(roleToBadgeVariant("ADMIN")).toBe("provider");
  });
});

// ---------------------------------------------------------------------------
// statusLabel
// ---------------------------------------------------------------------------
describe("statusLabel", () => {
  it("returns patient-facing label for PENDING_PROVIDER", () => {
    expect(statusLabel("PENDING_PROVIDER", "PATIENT")).toBe(
      "Awaiting Confirmation",
    );
  });

  it("returns provider-facing label for PENDING_PROVIDER", () => {
    expect(statusLabel("PENDING_PROVIDER", "PROVIDER")).toBe("Action Required");
  });

  it("returns patient-facing label for PENDING_PATIENT", () => {
    expect(statusLabel("PENDING_PATIENT", "PATIENT")).toBe("Action Required");
  });

  it("returns provider-facing label for PENDING_PATIENT", () => {
    expect(statusLabel("PENDING_PATIENT", "PROVIDER")).toBe("Pending");
  });

  it("returns same label for CONFIRMED regardless of role", () => {
    expect(statusLabel("CONFIRMED", "PATIENT")).toBe("Confirmed");
    expect(statusLabel("CONFIRMED", "PROVIDER")).toBe("Confirmed");
  });

  it("returns same label for CANCELLED regardless of role", () => {
    expect(statusLabel("CANCELLED", "PATIENT")).toBe("Cancelled");
    expect(statusLabel("CANCELLED", "PROVIDER")).toBe("Cancelled");
  });

  it("falls back to formatted status string for unknown status", () => {
    expect(statusLabel("IN_REVIEW", "PATIENT")).toBe("IN REVIEW");
  });

  it("handles snake_case fallback formatting", () => {
    expect(statusLabel("NEEDS_APPROVAL", "PROVIDER")).toBe("NEEDS APPROVAL");
  });
});

// ---------------------------------------------------------------------------
// cn (class name merge)
// ---------------------------------------------------------------------------
describe("cn", () => {
  it("merges class names", () => {
    expect(cn("foo", "bar")).toBe("foo bar");
  });

  it("filters out falsy values", () => {
    expect(cn("foo", false && "bar", undefined, null, "baz")).toBe("foo baz");
  });

  it("resolves Tailwind conflicts via tailwind-merge", () => {
    // tailwind-merge should let the later class win for the same category
    const result = cn("px-2", "px-4");
    expect(result).toBe("px-4");
  });
});
