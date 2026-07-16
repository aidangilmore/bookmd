import { describe, it, expect } from "vitest";
import { requireData } from "@/lib/api-helpers";

describe("requireData", () => {
  it("resolves with data when data is present", async () => {
    const promise = Promise.resolve({ data: { id: "123", name: "Test" } });
    const result = await requireData(promise);
    expect(result).toEqual({ id: "123", name: "Test" });
  });

  it("throws when data is undefined", async () => {
    const promise = Promise.resolve({ data: undefined });
    await expect(requireData(promise)).rejects.toThrow("API returned no data");
  });

  it("throws when data is null", async () => {
    const promise = Promise.resolve({ data: null });
    await expect(requireData(promise)).rejects.toThrow("API returned no data");
  });

  it("throws when response has no data property", async () => {
    const promise = Promise.resolve({} as { data?: unknown });
    await expect(requireData(promise)).rejects.toThrow("API returned no data");
  });

  it("passes through API errors (rejected promise)", async () => {
    const error = new Error("Network error");
    const promise = Promise.reject(error);
    await expect(requireData(promise)).rejects.toThrow("Network error");
  });
});
