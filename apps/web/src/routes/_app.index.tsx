import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { FoodLogSheet } from "../components/food/FoodLogSheet.tsx";
import { MealsCard } from "../components/food/MealsCard.tsx";
import { type UndoNote, UndoToast } from "../components/food/UndoToast.tsx";
import { Highlights } from "../components/Highlights.tsx";
import { IfThenCard } from "../components/IfThenCard.tsx";
import { EyeIcon, EyeOffIcon } from "../components/icons.tsx";
import { LogMenu, type LogSheet } from "../components/LogMenu.tsx";
import { MeasureDue } from "../components/MeasureDue.tsx";
import { MissedDays } from "../components/MissedDays.tsx";
import { NextSessionCard } from "../components/NextSessionCard.tsx";
import { SummaryCard } from "../components/SummaryCard.tsx";
import { SyncWaiting } from "../components/SyncWaiting.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { savedTargets, TargetCard, targetsQueryOptions } from "../components/TargetCard.tsx";
import { TodayChecklist } from "../components/TodayChecklist.tsx";
import { TodayDone, useTodayDone } from "../components/TodayDone.tsx";
import { GlassButton } from "../components/ui.tsx";
import { WeighOnlyCard } from "../components/WeighOnlyCard.tsx";
import { useActiveSession } from "../data/activeSession.ts";
import { useFoodNow } from "../data/food.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { dayLabel } from "../lib/today.ts";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({
  // ?ghi=can-nang opens the weigh-in sheet straight away (the morning weigh-in reminder's way in),
  // ?ghi=an the meal sheet (Phân tích cơ thể's "log food" row).
  validateSearch: (search: Record<string, unknown>): { ghi?: "can-nang" | "an" } =>
    search.ghi === "can-nang" || search.ghi === "an" ? { ghi: search.ghi } : {},
  component: Home,
});

/** Today's session slot: the next session, or (once done today) a look back at it. */
function SessionSlot() {
  const [active] = useActiveSession();
  const done = useTodayDone();
  // A session in progress (or still being read) keeps the usual card, with its resume button.
  if (active !== null || done.length === 0) return <NextSessionCard />;
  return <TodayDone rows={done} />;
}

/**
 * The dashboard: the next session, today's things to do and targets, the weight and streak tiles, a
 * row on a measuring day, today's meals, the habit card, the targets in detail. Logging goes through the "+"
 * in the top bar and the checklist's rows still to do, which open the same sheets. One meal sheet
 * and one undo note serve the whole screen.
 */
function Home() {
  const now = new Date();
  const { ghi } = Route.useSearch();
  const navigate = useNavigate();
  const [detail, setDetail] = useState(false);
  const [logging, setLogging] = useState(ghi === "an");
  const [sheet, setSheet] = useState<LogSheet | null>(ghi === "can-nang" ? "weigh" : null);
  const [note, setNote] = useState<UndoNote | null>(null);
  const [hidden, toggleHidden] = useHiddenNumbers();
  const slot = useRef<HTMLDivElement>(null);
  // Read, never asked for here: TargetCard does that (after the profile check).
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  const weighOnly = targets?.logFood === false;
  const ateToday = (useFoodNow(targets).data?.items.length ?? 0) > 0;
  const openLog = () => setLogging(true);
  const openSheet = (next: LogSheet | null) => {
    setSheet(next);
    // Opened by the reminder's link: a reload or a step back must not open it again.
    if (next === null && ghi) void navigate({ to: "/", search: {}, replace: true });
  };
  const closeLog = () => {
    setLogging(false);
    if (ghi) void navigate({ to: "/", search: {}, replace: true });
  };
  return (
    <TabPage
      title={t("Hôm nay")}
      subtitle={dayLabel(now)}
      actions={
        <>
          <GlassButton aria-label={hidden ? t("Hiện số") : t("Ẩn số")} onClick={toggleHidden}>
            {hidden ? <EyeIcon /> : <EyeOffIcon />}
          </GlassButton>
          <LogMenu onLogFood={openLog} open={sheet} onOpen={openSheet} />
        </>
      }
    >
      <SyncWaiting />
      {/* The session first, right under the date: it is what the day is opened for, and its start
          button is on the first screen. Where the checklist's session row scrolls back to; empty,
          so the cards keep their spacing. */}
      <div ref={slot} />
      <SessionSlot />
      <TodayChecklist
        onOpen={(kind) => {
          if (kind === "weigh" || kind === "sleep") setSheet(kind);
          else if (kind === "train") slot.current?.scrollIntoView?.({ block: "start" });
          else openLog();
        }}
      />
      <MissedDays onNote={setNote} />
      {weighOnly ? (
        <WeighOnlyCard />
      ) : (
        <SummaryCard onDetails={() => setDetail(true)} onLog={openLog} />
      )}
      <Highlights />
      <MeasureDue />
      {/* "Chỉ cần cân": no empty card asking for a first meal; what he does log still shows. */}
      {(!weighOnly || ateToday) && <MealsCard onNote={setNote} onLog={openLog} />}
      <IfThenCard />
      <TargetCard open={detail} onClose={() => setDetail(false)} />
      {logging && <FoodLogSheet onClose={closeLog} onNote={setNote} />}
      <UndoToast note={note} onDone={() => setNote(null)} />
    </TabPage>
  );
}
