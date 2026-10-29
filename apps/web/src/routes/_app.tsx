import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { TabBar } from "../components/TabBar.tsx";
// Loaded before the first flush: it folds sent food ops into the saved copy of today.
import "../data/food.ts";
import { startSyncTriggers } from "../data/outbox.ts";
import { refreshRecords } from "../data/records.ts";
import { requireMe, useLogoutOn401 } from "../lib/guards.ts";
import { profileQueryOptions, readProfileFlag, writeProfileFlag } from "../lib/onboarding.ts";
import { isOnline } from "../lib/online.ts";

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
  // Records for celebrating a new one, also offline later. Per user; it never rejects.
  // biome-ignore lint/correctness/useExhaustiveDependencies: user.id re-runs it for another user.
  useEffect(() => {
    if (isOnline()) void refreshRecords();
  }, [user.id]);

  // Offline, timeout or any error: do nothing, so an offline user is never pushed into onboarding.
  const { data } = useQuery(profileQueryOptions);
  useEffect(() => {
    if (!data) return;
    writeProfileFlag(user.id, data.profile !== null);
    if (data.profile === null) void navigate({ to: "/bat-dau/an-toan" });
  }, [data, user.id, navigate]);

  return (
    <>
      <Outlet />
      <TabBar />
    </>
  );
}
