"use client";

import { useAuth } from "./useAuth";

export function useTimeZone(): string {
  const { user } = useAuth();
  return user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}
