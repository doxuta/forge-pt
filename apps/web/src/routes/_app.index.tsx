import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FoodLogSheet } from "../components/food/FoodLogSheet.tsx";
import { FoodRings } from "../components/food/FoodRings.tsx";
import { MealsCard } from "../components/food/MealsCard.tsx";
import { type UndoNote, UndoToast } from "../components/food/UndoToast.tsx";
import { IfThenCard } from "../components/IfThenCard.tsx";
import { NextSessionCard } from "../components/NextSessionCard.tsx";
import { QuickActions } from "../components/QuickActions.tsx";
import { StreakCard } from "../components/StreakCard.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { TargetCard } from "../components/TargetCard.tsx";
import { dayLabel, greeting } from "../lib/today.ts";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({ component: Home });

/**
 * The dashboard: today's eating against the targets, this week, the next session, today's meals,
 * the plan and targets, then the shortcuts. One meal sheet and one undo note serve every card.
 */
function Home() {
  const { user } = Route.useRouteContext();
  const now = new Date();
  const hello = user.displayName ? `${greeting(now)}, ${user.displayName}.` : `${greeting(now)}.`;
  const [logging, setLogging] = useState(false);
  const [note, setNote] = useState<UndoNote | null>(null);
  const openLog = () => setLogging(true);
  return (
    <TabPage title="Hôm nay" eyebrow={dayLabel(now)} lead={hello}>
      <FoodRings onLog={openLog} />
      <StreakCard />
      <NextSessionCard />
      <MealsCard onLog={openLog} onNote={setNote} />
      <IfThenCard />
      <TargetCard />
      <QuickActions onLogFood={openLog} />
      {logging && <FoodLogSheet onClose={() => setLogging(false)} onNote={setNote} />}
      <UndoToast note={note} onDone={() => setNote(null)} />
    </TabPage>
  );
}
