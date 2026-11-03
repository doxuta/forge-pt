import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FoodLogSheet } from "../components/food/FoodLogSheet.tsx";
import { MealsCard } from "../components/food/MealsCard.tsx";
import { type UndoNote, UndoToast } from "../components/food/UndoToast.tsx";
import { Highlights } from "../components/Highlights.tsx";
import { IfThenCard } from "../components/IfThenCard.tsx";
import { LogMenu } from "../components/LogMenu.tsx";
import { MeasureDue } from "../components/MeasureDue.tsx";
import { NextSessionCard } from "../components/NextSessionCard.tsx";
import { SummaryCard } from "../components/SummaryCard.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { TargetCard } from "../components/TargetCard.tsx";
import { TodayChecklist } from "../components/TodayChecklist.tsx";
import { TodayDone, useTodayDone } from "../components/TodayDone.tsx";
import { useActiveSession } from "../data/activeSession.ts";
import { t } from "../lib/i18n.ts";
import { dayLabel } from "../lib/today.ts";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({ component: Home });

/** Today's session slot: the next session, or (once done today) a look back at it. */
function SessionSlot() {
  const [active] = useActiveSession();
  const done = useTodayDone();
  // A session in progress (or still being read) keeps the usual card, with its resume button.
  if (active !== null || done.length === 0) return <NextSessionCard />;
  return <TodayDone rows={done} />;
}

/**
 * The dashboard: today's targets, the next session, the weight and streak tiles, a row on a
 * measuring day, today's meals, the habit card, the targets in detail. Logging goes through the "+" in the top bar only. One
 * meal sheet and one undo note serve the whole screen.
 */
function Home() {
  const now = new Date();
  const [detail, setDetail] = useState(false);
  const [logging, setLogging] = useState(false);
  const [note, setNote] = useState<UndoNote | null>(null);
  const openLog = () => setLogging(true);
  return (
    <TabPage
      title={t("Hôm nay")}
      subtitle={dayLabel(now)}
      actions={<LogMenu onLogFood={openLog} />}
    >
      <TodayChecklist />
      <SummaryCard onDetails={() => setDetail(true)} />
      <SessionSlot />
      <Highlights />
      <MeasureDue />
      <MealsCard onNote={setNote} />
      <IfThenCard />
      <TargetCard open={detail} onClose={() => setDetail(false)} />
      {logging && <FoodLogSheet onClose={() => setLogging(false)} onNote={setNote} />}
      <UndoToast note={note} onDone={() => setNote(null)} />
    </TabPage>
  );
}
