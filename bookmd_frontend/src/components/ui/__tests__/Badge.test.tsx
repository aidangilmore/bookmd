import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/ui/Badge";

describe("Badge", () => {
  it("renders children text", () => {
    render(<Badge variant="confirmed">Confirmed</Badge>);
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
  });

  it("renders with pending_provider variant", () => {
    render(<Badge variant="pending_provider">Awaiting Confirmation</Badge>);
    const badge = screen.getByRole("status");
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass("bg-amber-100");
  });

  it("renders with pending_patient variant", () => {
    render(<Badge variant="pending_patient">Action Required</Badge>);
    const badge = screen.getByRole("status");
    expect(badge).toHaveClass("bg-orange-100");
  });

  it("renders with confirmed variant", () => {
    render(<Badge variant="confirmed">Confirmed</Badge>);
    const badge = screen.getByRole("status");
    expect(badge).toHaveClass("bg-success-100");
  });

  it("renders with cancelled variant", () => {
    render(<Badge variant="cancelled">Cancelled</Badge>);
    const badge = screen.getByRole("status");
    expect(badge).toHaveClass("bg-gray-100");
  });

  it("renders with patient role variant", () => {
    render(<Badge variant="patient">Patient</Badge>);
    const badge = screen.getByRole("status");
    expect(badge).toHaveClass("bg-blue-100");
  });

  it("renders with provider role variant", () => {
    render(<Badge variant="provider">Provider</Badge>);
    const badge = screen.getByRole("status");
    expect(badge).toHaveClass("bg-purple-100");
  });

  it("merges additional className", () => {
    render(
      <Badge variant="confirmed" className="extra-class">
        With Extra
      </Badge>,
    );
    const badge = screen.getByRole("status");
    expect(badge).toHaveClass("extra-class");
  });

  it("passes additional HTML attributes", () => {
    render(
      <Badge variant="confirmed" data-testid="my-badge">
        Test
      </Badge>,
    );
    expect(screen.getByTestId("my-badge")).toBeInTheDocument();
  });

  it("has role='status' for accessibility", () => {
    render(<Badge variant="confirmed">Accessible</Badge>);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("calls onClick handler when clicked", () => {
    const onClick = vi.fn();
    render(
      <Badge variant="confirmed" onClick={onClick}>
        Clickable
      </Badge>,
    );
    screen.getByText("Clickable").click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
