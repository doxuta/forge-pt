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
export async function fetchMe(): Promise<User> {
  try {
    const { user } = await api<{ user: User }>("/api/me");
    writeCachedMe(user);
    return user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      writeCachedMe(null);
      throw err;
    }
    const cached = readCachedMe();
    if (cached) return cached;
    throw err;
  }
}

// networkMode "always": the default ("online") pauses the query while the browser reports
// offline, so fetchMe would never reach its cached fallback and the guard would hang.
export const meQueryOptions = queryOptions({
  queryKey: ["me"],
  queryFn: fetchMe,
  networkMode: "always",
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
  writeCachedMe(user);
}

// Clears the local user even when the POST fails (offline): the user must always reach login.
export async function logout(): Promise<void> {
  try {
    await postJson("/api/auth/logout", {});
  } catch {}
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
  writeCachedMe(user);
}
