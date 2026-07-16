/**
 * Unwrap the { data } envelope returned by the generated SDK.
 * Throws if data is missing so TanStack Query registers the error.
 */
export async function requireData<T>(
  promise: Promise<{ data?: T }>,
): Promise<T> {
  const r = await promise;
  if (!r.data) throw new Error("API returned no data");
  return r.data;
}
