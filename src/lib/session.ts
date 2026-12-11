import type { AdminUser } from "./types";

/**
 * Per-tab cache of the signed-in user, so a full page reload doesn't have to
 * hit /api/auth/me every time (the API rate-limits /api/auth/* to 40 requests
 * per 15 minutes). The session itself is still enforced by the API: every
 * /api/admin/* call made right after the gate would 401 and bounce to /login.
 */
const KEY = "sa_admin_user";
const MAX_AGE_MS = 10 * 60 * 1000;

export function readCachedUser(): AdminUser | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const { user, at } = JSON.parse(raw) as { user: AdminUser; at: number };
    if (!user?.email || Date.now() - at > MAX_AGE_MS) return null;
    return user;
  } catch {
    return null;
  }
}

export function cacheUser(user: AdminUser) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ user, at: Date.now() }));
  } catch {
    /* storage unavailable: fine */
  }
}

export function clearCachedUser() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
