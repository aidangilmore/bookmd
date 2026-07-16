"use client";

import Cookies from "js-cookie";
import { client } from "@/generated/client.gen";
import { TOKEN_COOKIE, USER_ID_COOKIE } from "./constants";

export const SESSION_EXPIRED_KEY = "bookmd_session_expired";
export const SESSION_EXPIRED_EVENT = "bookmd:session-expired";

client.setConfig({
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000",
});

client.interceptors.request.use((request) => {
  const token = Cookies.get(TOKEN_COOKIE);
  if (token) {
    request.headers.set("Authorization", `Bearer ${token}`);
  }
  return request;
});

// Guard against multiple parallel requests all getting 401 at once.
// Only the first one triggers the session-expired flow.
let sessionExpiredDispatched = false;

client.interceptors.response.use((response) => {
  if (response.status === 401 && !sessionExpiredDispatched) {
    sessionExpiredDispatched = true;
    Cookies.remove(TOKEN_COOKIE);
    Cookies.remove(USER_ID_COOKIE);
    try {
      sessionStorage.setItem(SESSION_EXPIRED_KEY, "true");
    } catch {
      /* private browsing */
    }
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  return response;
});
