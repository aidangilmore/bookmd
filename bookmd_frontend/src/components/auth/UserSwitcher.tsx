"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useUsers } from "@/hooks/useUsers";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Root as FieldRoot, Label as FieldLabel } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { roleToBadgeVariant } from "@/lib/variants";
import type { User } from "@/generated/types.gen";

interface UserSwitcherProps {
  initialUsers?: User[];
}

export function UserSwitcher({ initialUsers }: UserSwitcherProps) {
  const router = useRouter();
  const { login } = useAuth();
  const [search, setSearch] = useState("");
  const [loggingIn, setLoggingIn] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const { data, isLoading } = useUsers({ limit: 100 });

  const users = data?.data ?? initialUsers ?? [];
  const showLoading = isLoading && users.length === 0;

  const filtered = search
    ? users.filter(
        (u) =>
          u.first_name.toLowerCase().includes(search.toLowerCase()) ||
          u.last_name.toLowerCase().includes(search.toLowerCase()) ||
          u.email_address.toLowerCase().includes(search.toLowerCase()),
      )
    : users;

  const handleLogin = async (email: string, userId: string) => {
    setLoggingIn(userId);
    setLoginError(null);
    try {
      await login(email);
      router.push("/dashboard");
    } catch (err) {
      setLoggingIn(null);
      setLoginError(
        err instanceof Error ? err.message : "Login failed. Please try again.",
      );
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          BookMD
        </h1>
        <p className="mt-2 text-gray-500 dark:text-gray-400 dark:text-gray-500">
          Choose an account to continue
        </p>
      </div>

      <div className="mt-6">
        <FieldRoot>
          <FieldLabel className="sr-only">Search users</FieldLabel>
          <Input
            type="text"
            placeholder="Search users…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FieldRoot>
        {loginError && (
          <Alert variant="error" className="mt-2">
            {loginError}
          </Alert>
        )}
      </div>

      {showLoading && (
        <div
          className="mt-4 space-y-2"
          role="status"
          aria-label="Loading users"
        >
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      )}

      {!showLoading && (
        <div className="mt-4" role="list">
          {filtered.length === 0 && (
            <p className="py-8 text-center text-gray-400 dark:text-gray-500">
              No users found.
            </p>
          )}

          {filtered.map((u) => (
            <div
              key={u.id}
              role="listitem"
              className="mb-2 flex items-center justify-between rounded-lg border bg-white dark:bg-gray-950 p-3"
            >
              <div>
                <p className="font-medium text-gray-900 dark:text-gray-100">
                  {u.first_name} {u.last_name}
                </p>
                <div className="mt-0.5 flex items-center gap-2">
                  <Badge variant={roleToBadgeVariant(u.user_type)}>
                    {u.user_type}
                  </Badge>
                  <span className="text-sm text-gray-400 dark:text-gray-500">
                    {u.email_address}
                  </span>
                </div>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleLogin(u.email_address, u.id)}
                disabled={loggingIn === u.id}
                aria-label={`Log in as ${u.first_name} ${u.last_name}`}
                aria-busy={loggingIn === u.id}
              >
                {loggingIn === u.id ? "…" : "Log in"}
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 text-center">
        <Button variant="secondary" onClick={() => router.push("/users/new")}>
          + Create New User
        </Button>
      </div>
    </div>
  );
}
