import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { ApiError, api, postJson } from "./api.ts";

export type User = {
  id: string;
  displayName: string;
  role: "owner" | "member";
  aiEnabled: boolean;
};

export const ME_STORAGE_KEY = "forge.me";

// Storage can throw (Safari private mode, quota); losing the offline cache must not break login.
function readCachedMe(): User | null {
  try {
    const raw = localStorage.getItem(ME_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function writeCachedMe(user: User | null) {
  try {
    if (user) localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(ME_STORAGE_KEY);
  } catch {}
}

/**
 * Offline-safe /api/me. A definite 401 clears the cache and rethrows (logged out).
 * Any other failure (offline, timeout, 5xx) falls back to the last good result,
 * and only rethrows when nothing was ever cached.
 */
// Bumped by logout and sign-in: a /api/me answer that started before either is stale and must
// not rewrite the cached user (e.g. a 200 landing after "Đăng xuất" was tapped).
let authEpoch = 0;

export async function fetchMe(): Promise<User> {
  if (isLogoutPending()) {
    // Never hand back the server's user while a logout is owed. Sent or not, the user asked to
    // log out, so this start ends logged out (401); the flag clears only once the server agreed.
    try {
      await postJson("/api/auth/logout", {});
      setLogoutPending(false);
    } catch {}
    writeCachedMe(null);
    throw new ApiError(401, "logged_out");
  }
  const epoch = authEpoch;
  try {
    const { user } = await api<{ user: User }>("/api/me");
    if (epoch === authEpoch) writeCachedMe(user);
    return user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      if (epoch === authEpoch) writeCachedMe(null);
      throw err;
    }
    const cached = readCachedMe();
    if (cached) return cached;
    throw err;
  }
}

/** The last good /api/me, unless a logout is owed: then the user must see the login screen. */
export const cachedMe = (): User | null => (isLogoutPending() ? null : readCachedMe());

// networkMode "always": the default ("online") pauses the query while the browser reports
// offline, so fetchMe would never reach its cached fallback and the guard would hang.
// retry false: fetchMe already falls back to the cache, so what it throws is final (a 401 must
// log out now, not after useQuery's backoff).
export const meQueryOptions = queryOptions({
  queryKey: ["me"],
  queryFn: fetchMe,
  networkMode: "always",
  retry: false,
});

export const useMe = () => useQuery(meQueryOptions);

export async function registerWithPasskey(inviteCode: string, displayName: string): Promise<void> {
  const { challengeId, options } = await postJson<{
    challengeId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>("/api/auth/register/options", { inviteCode, displayName });
  const response = await startRegistration({ optionsJSON: options });
  const { user } = await postJson<{ user: User }>("/api/auth/register/verify", {
    challengeId,
    inviteCode,
    response,
  });
  signedIn(user);
}

// Set when "Đăng xuất" could not reach the server. The server session is still alive, so
// fetchMe must finish the logout before it trusts /api/me again.
export const LOGOUT_PENDING_KEY = "forge.logoutPending";

function setLogoutPending(on: boolean) {
  try {
    if (on) localStorage.setItem(LOGOUT_PENDING_KEY, "1");
    else localStorage.removeItem(LOGOUT_PENDING_KEY);
  } catch {}
}

function isLogoutPending(): boolean {
  try {
    return localStorage.getItem(LOGOUT_PENDING_KEY) === "1";
  } catch {
    return false;
  }
}

// A fresh login supersedes any pending logout; otherwise the next start would kill the new session.
function signedIn(user: User) {
  authEpoch++;
  setLogoutPending(false);
  writeCachedMe(user);
}

// Clears the local user even when the POST fails (offline): the user must always reach login.
export async function logout(): Promise<void> {
  authEpoch++;
  try {
    await postJson("/api/auth/logout", {});
  } catch {
    setLogoutPending(true);
  }
  writeCachedMe(null);
}

export async function loginWithPasskey(): Promise<void> {
  const { challengeId, options } = await postJson<{
    challengeId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  }>("/api/auth/login/options", {});
  const response = await startAuthentication({ optionsJSON: options });
  const { user } = await postJson<{ user: User }>("/api/auth/login/verify", {
    challengeId,
    response,
  });
  signedIn(user);
}
