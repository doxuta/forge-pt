import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { openUserDb } from "../data/db.ts";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError } from "./api.ts";
import { cachedMe, meQueryOptions, type User, useMe } from "./auth.ts";

/**
 * Login guard for the `_app` and `_onboard` layouts' beforeLoad. A known user passes at once
 * (the Mac may be asleep, the gym signal weak) and useMe revalidates in the background; with
 * nothing cached it waits for /api/me. Opens the user's own Dexie DB and pushes queued ops.
 */
export async function requireMe({ queryClient }: { queryClient: QueryClient }): Promise<User> {
  let user = cachedMe();
  if (user) {
    queryClient.setQueryData(meQueryOptions.queryKey, user);
  } else {
    // fetchMe only throws on a definite 401 or when offline with nothing cached.
    try {
      user = await queryClient.fetchQuery(meQueryOptions);
    } catch {
      throw redirect({ to: "/dang-nhap" });
    }
  }
  openUserDb(user.id);
  // Background flush: whatever fails stays queued for the next trigger.
  flushOutbox().catch(() => {});
  return user;
}

/**
 * The background /api/me revalidation found the session gone: drop every cached query of this
 * user before leaving, so nothing of theirs shows after the next login. Their Dexie DB stays:
 * unsynced work is pushed when they sign in again.
 */
export function useLogoutOn401(): void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { error } = useMe();
  useEffect(() => {
    if (!(error instanceof ApiError && error.status === 401)) return;
    queryClient.clear();
    void navigate({ to: "/dang-nhap" });
  }, [error, navigate, queryClient]);
}
