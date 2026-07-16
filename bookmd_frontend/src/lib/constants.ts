export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;
export const UNDO_WINDOW_SECONDS =
  Number(process.env.NEXT_PUBLIC_UNDO_WINDOW_SECONDS) || 15;

export const TOKEN_COOKIE = "bookmd_token";
export const USER_ID_COOKIE = "bookmd_user_id";
