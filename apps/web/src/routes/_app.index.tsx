import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FoodLogSheet } from "../components/food/FoodLogSheet.tsx";
import { MealsCard } from "../components/food/MealsCard.tsx";
import { type UndoNote, UndoToast } from "../components/food/UndoToast.tsx";
import { Highlights } from "../components/Highlights.tsx";
import { IfThenCard } from "../components/IfThenCard.tsx";
import { NextSessionCard } from "../components/NextSessionCard.tsx";
import { QuickActions } from "../components/QuickActions.tsx";
import { SummaryCard } from "../components/SummaryCard.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { TargetCard } from "../components/TargetCard.tsx";
import { TodayDone } from "../components/TodayDone.tsx";
import { dayLabel, greeting } from "../lib/today.ts";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({ component: Home });

/**
 * The dashboard (spec addendum B.4): the rings, the next session, a 2 × 2 grid (this week, the
 * streak, the weight, today's meals), the meal list, the habit card, the targets in detail, then
 * the shortcuts. One meal sheet
 * and one undo note serve every card.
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
      <SummaryCard onLog={openLog} />
      <NextSessionCard />
      <TodayDone />
      <Highlights onLog={openLog} />
      <MealsCard onLog={openLog} onNote={setNote} />
      <IfThenCard />
      <TargetCard />
      <QuickActions onLogFood={openLog} />
      {logging && <FoodLogSheet onClose={() => setLogging(false)} onNote={setNote} />}
      <UndoToast note={note} onDone={() => setNote(null)} />
    </TabPage>
  );
}
