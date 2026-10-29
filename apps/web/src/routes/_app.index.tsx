import { createFileRoute } from "@tanstack/react-router";
import { IfThenCard } from "../components/IfThenCard.tsx";
import { NextSessionCard } from "../components/NextSessionCard.tsx";
import { QuickActions } from "../components/QuickActions.tsx";
import { StreakCard } from "../components/StreakCard.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { TargetCard } from "../components/TargetCard.tsx";
import { dayLabel, greeting } from "../lib/today.ts";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({ component: Home });

/** The dashboard: this week, the next session, today's plan and targets, then the shortcuts. */
function Home() {
  const { user } = Route.useRouteContext();
  const now = new Date();
  const hello = user.displayName ? `${greeting(now)}, ${user.displayName}.` : `${greeting(now)}.`;
  return (
    <TabPage title="Hôm nay" eyebrow={dayLabel(now)} lead={hello}>
      <StreakCard />
      <NextSessionCard />
      <IfThenCard />
      <TargetCard />
      <QuickActions />
    </TabPage>
  );
}
