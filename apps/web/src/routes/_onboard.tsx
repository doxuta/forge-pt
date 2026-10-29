import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { requireMe, useLogoutOn401 } from "../lib/guards.ts";
import { profileQueryOptions, writeProfileFlag } from "../lib/onboarding.ts";
import { isOnline } from "../lib/online.ts";

// Pathless layout for /bat-dau/*: logged in only, never blocked on the profile, since these are
// the screens that create it.
export const Route = createFileRoute("/_onboard")({
  beforeLoad: async ({ context }) => ({ user: await requireMe(context) }),
  component: OnboardLayout,
});

function OnboardLayout() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  useLogoutOn401();

  // A stale "0" flag (e.g. onboarded on another device) would trap the user here and let them
  // overwrite their profile and program. One background check per mount, online only: no
  // useQuery, so a focus or reconnect refetch cannot bounce the user out mid-submit.
  useEffect(() => {
    if (!isOnline()) return;
    queryClient
      .fetchQuery(profileQueryOptions)
      .then(({ profile }) => {
        if (!profile) return;
        // Flag first, or the _app guard reads "0" and sends the user straight back.
        writeProfileFlag(user.id, true);
        void navigate({ to: "/" });
      })
      .catch(() => {});
  }, [queryClient, navigate, user.id]);

  return <Outlet />;
}
