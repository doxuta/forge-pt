import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { startSyncTriggers } from "../data/outbox.ts";
import { requireMe, useLogoutOn401 } from "../lib/guards.ts";
import { profileQueryOptions, readProfileFlag, writeProfileFlag } from "../lib/onboarding.ts";

// Pathless layout for every training screen: logged in, and a profile on file.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context }) => {
    const user = await requireMe(context);
    // Only the stored flag is read here, so nothing waits for the network. "0" is a definite
    // "no profile" from the server; no flag lets the layout's query decide.
    if (readProfileFlag(user.id) === "0") throw redirect({ to: "/bat-dau/an-toan" });
    return { user };
  },
  component: AppLayout,
});

function AppLayout() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  useLogoutOn401();
  useEffect(() => startSyncTriggers(), []);

  // Offline, timeout or any error: do nothing, so an offline user is never pushed into onboarding.
  const { data } = useQuery(profileQueryOptions);
  useEffect(() => {
    if (!data) return;
    writeProfileFlag(user.id, data.profile !== null);
    if (data.profile === null) void navigate({ to: "/bat-dau/an-toan" });
  }, [data, user.id, navigate]);

  return <Outlet />;
}
