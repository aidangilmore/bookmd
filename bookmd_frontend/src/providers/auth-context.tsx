"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import Cookies from "js-cookie";
import { client } from "@/generated/client.gen";
import {
  getCurrentUser,
  login as loginSdk,
  listUsers,
  logout as logoutSdk,
} from "@/generated/sdk.gen";
import type { User } from "@/generated/types.gen";
import { TOKEN_COOKIE, USER_ID_COOKIE } from "@/lib/constants";
import { SESSION_EXPIRED_EVENT } from "@/lib/client-init";
import { queryClient } from "@/lib/query-client";

export type AuthUser = User;

export interface AuthState {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string) => Promise<void>;
  loginWithUserId: (userId: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initialized, setInitialized] = useState(false);

  // Restore token from cookie on mount
  useEffect(() => {
    const saved = Cookies.get(TOKEN_COOKIE);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialization from external store
    if (saved) setToken(saved);
    setInitialized(true);
  }, []);

  // Fetch user when token changes
  useEffect(() => {
    if (!initialized) return;
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset state when token is cleared
      setUser(null);
      return;
    }
    getCurrentUser({ client, throwOnError: true })
      .then((r) => {
        if ("data" in r) setUser(r.data as User);
      })
      .catch(() => {
        Cookies.remove(TOKEN_COOKIE);
        Cookies.remove(USER_ID_COOKIE);
        setToken(null);
        setUser(null);
      });
  }, [token, initialized]);

  // Listen for global session-expired events (triggered by 401 response interceptor)
  useEffect(() => {
    const handleExpired = () => {
      setToken(null);
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () =>
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, []);

  const login = useCallback(async (email: string) => {
    const r = await loginSdk({ client, body: { email }, throwOnError: true });
    const res =
      "data" in r
        ? (r.data as { token: string; user_id: string; expires_at_ns: number })
        : null;
    if (!res) throw new Error("Login failed");
    Cookies.set(TOKEN_COOKIE, res.token, { sameSite: "lax" });
    Cookies.set(USER_ID_COOKIE, res.user_id, { sameSite: "lax" });
    setToken(res.token);
  }, []);

  const loginWithUserId = useCallback(
    async (userId: string) => {
      const r = await listUsers({
        client,
        query: { acknowledge_unsafe: "true" },
        throwOnError: true,
      });
      const data = "data" in r ? r.data : null;
      const target = data?.data.find((u) => u.id === userId);
      if (!target) throw new Error("User not found");
      await login(target.email_address);
    },
    [login],
  );

  const logout = useCallback(async () => {
    if (token) {
      try {
        await logoutSdk({ client, throwOnError: true });
      } catch (err) {
        console.error("Logout API call failed:", err);
      }
    }
    Cookies.remove(TOKEN_COOKIE);
    Cookies.remove(USER_ID_COOKIE);
    setToken(null);
    setUser(null);
    queryClient.clear();
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: !!token && !!user,
        isLoading: !initialized,
        login,
        loginWithUserId,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
