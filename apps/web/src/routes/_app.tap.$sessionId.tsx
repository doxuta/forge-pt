import { exerciseById } from "@forge/content";
import {
  adjustNextSetLoad,
  bestOf,
  bestsFrom,
  type Exercise,
  formatNumberVi as formatKg,
  isNewRecord,
  type PersonalBest,
  type PlannedExercise,
  type PlannedSet,
  parseKg,
  type Reason,
  roundToIncrement,
  type SetLog,
  type SyncOp,
} from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, Button, Navbar, Page } from "konsta/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmergencyStop } from "../components/EmergencyStop.tsx";
import { ExerciseImages } from "../components/ExerciseImages.tsx";
import { type FinishAnswers, FinishSheet } from "../components/FinishSheet.tsx";
import { ActiveReadError, nextSessionQueryOptions } from "../components/NextSessionCard.tsx";
import { PainSheet } from "../components/PainSheet.tsx";
import { RecordCelebration, recordLine } from "../components/RecordCelebration.tsx";
import { RestTimer } from "../components/RestTimer.tsx";
import { type LoadKind, type SetForm, SetRow } from "../components/SetRow.tsx";
import { SwapSheet } from "../components/SwapSheet.tsx";
import { VideoLink } from "../components/VideoLink.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { type ActiveSession, saveActiveSession, useActiveSession } from "../data/activeSession.ts";
import type { SessionRecord } from "../data/db.ts";
import { enqueue } from "../data/outbox.ts";
import { getRecord, refreshRecords, storeRecords } from "../data/records.ts";
import { statsQueryOptions } from "../data/stats.ts";
import { closeAudio, installAudioRearm, unlockAudio } from "../lib/beep.ts";
import { requestWakeLock } from "../lib/wakeLock.ts";

export const Route = createFileRoute("/_app/tap/$sessionId")({ component: SessionScreen });

// A swapped-in exercise restarts at RIR 3 with calibration; plyo keeps the builder's 3–5 jumps.
const SWAP_TARGET_RIR = 3;
const PLYO_REPS: [number, number] = [3, 5];
const PAIN_LOAD_FACTOR = 0.9; // "Giảm 10%"

// Session screens currently mounted (0 or 1, briefly 2 under StrictMode).
let mountedScreens = 0;
/** Height of the fixed bar (and the page spacer under the list); the root toasts sit above it. */
const BAR_SPACE = "calc(9rem + env(safe-area-inset-bottom))";
const TOAST_OFFSET = "--toast-offset";

const parseReps = (text: string) => {
  const t = text.trim();
  return /^\d{1,3}$/.test(t) && Number(t) <= 100 ? Number(t) : null;
};

/** The exercise now in an item's slot, and the sets to do for it. */
type ItemView = {
  item: PlannedExercise;
  exerciseId: string;
  ex: Exercise | undefined;
  kind: LoadKind;
  /** The planned exercise when this item was swapped, else null (what set.log sends). */
  swappedFrom: string | null;
  setAt: (i: number) => PlannedSet;
};

function viewOf(a: ActiveSession, item: PlannedExercise): ItemView {
  const swappedTo = a.swaps[item.itemKey];
  const exerciseId = swappedTo ?? item.exerciseId;
  const ex = exerciseById(exerciseId);
  const kind: LoadKind =
    item.role === "plyo" || ex?.pattern === "plyometric"
      ? "plyo"
      : ex?.loadType === "bodyweight"
        ? "bodyweight"
        : "external";
  return {
    item,
    exerciseId,
    ex,
    kind,
    swappedFrom: swappedTo === undefined ? null : item.exerciseId,
    // The plan is never edited: a swapped item's remaining sets are rebuilt from the new exercise.
    setAt: (i) =>
      swappedTo === undefined
        ? (item.sets[i] as PlannedSet)
        : kind === "plyo"
          ? { targetReps: PLYO_REPS, targetRir: null, loadKg: null }
          : {
              targetReps: ex?.repRange ?? (item.sets[i] as PlannedSet).targetReps,
              targetRir: SWAP_TARGET_RIR,
              loadKg: null,
            },
  };
}

const setKey = (itemKey: string, i: number) => `${itemKey}:${i}`;
/**
 * "Bài 2/7" and a segment per exercise: full once all its sets are logged, the current one marked.
 * Words carry the count; the colours only repeat it.
 */
function ExerciseStrip({ a, currentKey }: { a: ActiveSession; currentKey: string | null }) {
  const items = a.plan.exercises;
  const doneAll = (item: (typeof items)[number]) =>
    item.sets.every((_, i) => logOf(a, item.itemKey, i));
  const at = items.findIndex((item) => item.itemKey === currentKey);
  const shown = at >= 0 ? at + 1 : items.filter(doneAll).length;
  return (
    // pt-5: the opaque Navbar paints its background 16px below the bar (see TabPage).
    <div className="px-4 pt-5">
      <p className="text-[15px] leading-5 font-semibold">{`Bài ${shown}/${items.length}`}</p>
      <div aria-hidden="true" className="mt-1.5 flex gap-1">
        {items.map((item) => (
          <span
            key={item.itemKey}
            className={`h-1.5 flex-1 rounded-full ${
              doneAll(item)
                ? "bg-workout"
                : item.itemKey === currentKey
                  ? "bg-workout/50"
                  : "bg-workout/15 dark:bg-workout/25"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

const logOf = (a: ActiveSession, itemKey: string, i: number) =>
  a.logs.find((l) => l.itemKey === itemKey && l.setIndex === i);

/** The first set without a log, in plan order; null once every set is done. */
function currentSet(a: ActiveSession): { view: ItemView; index: number } | null {
  for (const item of a.plan.exercises) {
    const index = item.sets.findIndex((_, i) => !logOf(a, item.itemKey, i));
    if (index !== -1) return { view: viewOf(a, item), index };
  }
  return null;
}

/**
 * A pain picked but not yet on a set, as its own set.log on the exercise it was felt on: a warm-up
 * entry with no load and 0 reps, so it flags the muscles and holds that lift without counting as
 * a set. It is queued only, never added to `logs` (it would mark a set done).
 */
function painReport(cur: ActiveSession): SyncOp | null {
  if (cur.pendingPain === null) return null;
  const at = currentSet(cur);
  const last = cur.logs.at(-1);
  const where = at
    ? { exerciseId: at.view.exerciseId, setIndex: at.index, swappedFrom: at.view.swappedFrom }
    : last && {
        exerciseId: last.exerciseId,
        setIndex: last.setIndex,
        swappedFrom: last.swappedFrom,
      };
  if (!where) return null;
  return {
    op: "set.log",
    id: crypto.randomUUID(),
    sessionId: cur.sessionId,
    ...where,
    loadKg: null,
    reps: 0,
    rir: null,
    pain: cur.pendingPain,
    isWarmup: true,
    completedAt: new Date().toISOString(),
  };
}

/**
 * What an item can be swapped to: its substitutes, minus any exercise another item now uses, and
 * the planned exercise again once it was swapped away (picking it undoes the swap).
 */
function swapChoices(a: ActiveSession, view: ItemView): Exercise[] {
  const inUse = new Set(
    a.plan.exercises
      .filter((e) => e.itemKey !== view.item.itemKey)
      .map((e) => viewOf(a, e).exerciseId),
  );
  const ids =
    view.swappedFrom === null
      ? view.item.substitutes
      : [view.swappedFrom, ...view.item.substitutes];
  return ids
    .filter((id) => id !== view.exerciseId && !inUse.has(id))
    .map((id) => exerciseById(id))
    .filter((ex) => ex !== undefined);
}

/**
 * The record `log` sets, with the best it beat: the stored record raised by this session's earlier
 * sets of the exercise, so one exercise is celebrated again only above the level just celebrated.
 * Null without a stored record (a first time is not a record).
 */
function beatenRecord(
  cur: ActiveSession,
  ex: Exercise,
  log: SetLog,
  stored: PersonalBest | undefined,
): SessionRecord | null {
  const next = bestOf(ex, [log]);
  if (!next || !stored) return null;
  const earlier = bestOf(
    ex,
    cur.logs.filter((l) => l.exerciseId === ex.id),
  );
  const prev =
    earlier && earlier.kind === stored.kind && earlier.value > stored.value ? earlier : stored;
  return isNewRecord(prev, next) ? { ...next, previous: prev.value } : null;
}

/** "Tìm hiểu thêm" for a swapped item: the swap and its recalibration, not the planned lift's reasons. */
function swapReasons(view: ItemView): Reason[] {
  const swap: Reason = { ruleId: "swap.ranked" };
  if (view.kind === "plyo") return [swap, { ruleId: "plyo.block" }];
  const rir: Reason = { ruleId: "rir.target", params: { rir: SWAP_TARGET_RIR } };
  return view.kind === "external" ? [swap, { ruleId: "calibration.first_set" }, rir] : [swap, rir];
}

function SessionScreen() {
  const { sessionId } = Route.useParams();
  const [active, setActive, retryRead] = useActiveSession();

  // Keep the screen on and audio armed for as long as this route is open; failures are ignored.
  // Toasts move above the fixed bar, so no note ever covers Dừng khẩn cấp.
  useEffect(() => {
    mountedScreens++;
    const release = requestWakeLock();
    const offRearm = installAudioRearm();
    document.documentElement.style.setProperty(TOAST_OFFSET, BAR_SPACE);
    return () => {
      mountedScreens--;
      offRearm();
      // Deferred: StrictMode remounts at once, and the live mount keeps the shared lock and audio.
      queueMicrotask(() => {
        if (mountedScreens > 0) return;
        document.documentElement.style.removeProperty(TOAST_OFFSET);
        void release.then(
          (r) => r(),
          () => {},
        );
        void closeAudio();
      });
    };
  }, []);

  if (retryRead)
    return (
      <Page>
        <Navbar title={<h1>Buổi đang tập</h1>} />
        <ActiveReadError onRetry={retryRead} />
      </Page>
    );
  if (active === undefined) return null;
  if (active?.sessionId !== sessionId) {
    return (
      <Page>
        <Navbar title={<h1>Không có buổi đang tập</h1>} />
        <Block>
          <Link to="/" className="block py-2 text-center text-ink underline">
            Về màn Hôm nay
          </Link>
        </Block>
      </Page>
    );
  }
  return <Player active={active} onChange={setActive} />;
}

function Player({
  active: a,
  onChange,
}: {
  active: ActiveSession;
  onChange: (next: ActiveSession) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<"swap" | "pain" | "finish" | null>(null);
  const [why, setWhy] = useState<Reason[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<string | null>(null);
  const hideCelebration = useCallback(() => setCelebration(null), []);

  const current = currentSet(a);
  const key = current ? setKey(current.view.item.itemKey, current.index) : null;
  const suggested = current
    ? (a.nextLoads[key as string]?.loadKg ?? current.view.setAt(current.index).loadKg)
    : null;

  // Inputs of the set being done; they start over when the set or its exercise changes.
  const formKey = current ? `${key}:${current.view.exerciseId}` : null;
  const fresh = { key: formKey, kg: suggested === null ? "" : formatKg(suggested), reps: "" };
  const [form, setForm] = useState<SetForm & { key: string | null }>({ ...fresh, rir: null });
  const f = form.key === formKey ? form : { ...fresh, rir: null };
  if (form.key !== formKey) setForm(f);

  const kg = parseKg(f.kg);
  const reps = parseReps(f.reps);
  const kind = current?.view.kind;
  // RIR is required for loaded sets (owner decision 2026-10-29; Part 1 left it optional);
  // bodyweight sets keep it optional and plyo sets have none.
  const canDone =
    !busy && reps !== null && (kind !== "external" || (kg !== null && f.rir !== null));

  // Every change starts from the newest saved state, not this render's snapshot (a tap can
  // land before the previous save re-renders), and writes run one at a time in tap order.
  // The ref only moves after a write succeeds, so a failed write is never built upon.
  // Each link catches its own failure (change or write), so the queue never stays rejected.
  const latest = useRef(a);
  const queue = useRef<Promise<void>>(Promise.resolve());

  function update(
    change: (cur: ActiveSession) => ActiveSession | null | Promise<ActiveSession | null>,
    write: (next: ActiveSession) => Promise<void> = saveActiveSession,
    failText = "Không lưu được. Thử lại.",
  ): Promise<void> {
    queue.current = queue.current.then(async () => {
      try {
        const next = await change(latest.current);
        if (!next) return;
        await write(next);
        latest.current = next;
        onChange(next);
      } catch {
        setError(failText);
      }
    });
    return queue.current;
  }

  function onForm(next: SetForm) {
    setForm({ ...next, key: formKey });
    const typed = parseKg(next.kg);
    // A load the user typed is kept as theirs: autoregulation never overwrites it.
    if (key && next.kg !== f.kg && typed !== null && typed !== suggested) {
      void update((cur) => ({
        ...cur,
        nextLoads: { ...cur.nextLoads, [key]: { loadKg: typed, from: null, manual: true } },
      }));
    }
  }

  async function onDone() {
    // Still inside the tap: re-arm audio for the rest beep and keep the screen on.
    void unlockAudio();
    void requestWakeLock();
    if (reps === null || !canDone) return;
    let log: Omit<ActiveSession["logs"][number], "itemKey"> | undefined;
    let record: SessionRecord | null = null;
    let saved = false;
    setBusy(true);
    setError(null);
    await update(
      async (cur) => {
        // Built from the latest state, so a pain picked a moment ago is on this log. A set
        // already logged (double tap) or swapped since this render is left alone.
        const now = currentSet(cur);
        if (
          !now ||
          `${setKey(now.view.item.itemKey, now.index)}:${now.view.exerciseId}` !== formKey
        )
          return null;
        const { view, index } = now;
        const { itemKey } = view.item;
        const planned = view.setAt(index);
        const loadKg = view.kind === "external" ? kg : null;
        const rir = view.kind === "plyo" ? null : f.rir;
        log = {
          id: crypto.randomUUID(),
          sessionId: cur.sessionId,
          exerciseId: view.exerciseId,
          setIndex: index,
          loadKg,
          reps,
          rir,
          pain: cur.pendingPain,
          isWarmup: false,
          completedAt: new Date().toISOString(),
          swappedFrom: view.swappedFrom,
        };

        // Autoregulate the next set from the planned target RIR (it already holds deload,
        // return from a break and swap calibration), unless the user set that load by hand.
        const nextLoads = { ...cur.nextLoads };
        const nextKey = setKey(itemKey, index + 1);
        if (
          view.ex &&
          loadKg !== null &&
          rir !== null &&
          planned.targetRir !== null &&
          index + 1 < view.item.sets.length &&
          !nextLoads[nextKey]?.manual
        ) {
          const to = adjustNextSetLoad(loadKg, planned.targetRir, rir, reps, view.ex.incrementKg);
          nextLoads[nextKey] = { loadKg: to, from: to === loadKg ? null : loadKg, manual: false };
        }

        // A personal best, from the stored records only (works offline). Read inside the queue,
        // so taps stay in order; a failed read just skips the celebration.
        let newRecords = cur.newRecords;
        if (view.ex) {
          const stored = await getRecord(view.exerciseId).catch(() => undefined);
          record = beatenRecord(cur, view.ex, log, stored);
          if (record) {
            // One entry per exercise, still against the record the session started with.
            const first = cur.newRecords?.find((r) => r.exerciseId === view.exerciseId);
            newRecords = [
              ...(cur.newRecords ?? []).filter((r) => r.exerciseId !== view.exerciseId),
              { ...record, previous: first?.previous ?? record.previous },
            ];
          }
        }

        return {
          ...cur,
          logs: [...cur.logs, { ...log, itemKey }],
          nextLoads,
          pendingPain: null,
          restStartedAt: Date.now(),
          ...(newRecords && { newRecords }),
        };
      },
      async (next) => {
        if (!log) return;
        await enqueue({ op: "set.log", ...log }, async (db) => {
          await db.activeSession.put(next, "current");
        });
        saved = true;
      },
      "Không lưu được hiệp. Thử lại.",
    );
    setBusy(false);
    // Only for a set that was saved.
    if (saved && record) setCelebration(`Kỷ lục mới: ${recordLine(record)}`);
  }

  async function onSwap(exerciseId: string) {
    if (!current) return;
    const { itemKey, exerciseId: plannedId } = current.view.item;
    setSheet(null);
    let report: SyncOp | null = null;
    await update(
      (cur) => {
        // Pain felt on the exercise being replaced is logged on it now, never on the new one.
        report = painReport(cur);
        const swaps = { ...cur.swaps, [itemKey]: exerciseId };
        // Back to the planned exercise: no swap at all, so its planned loads return.
        if (exerciseId === plannedId) delete swaps[itemKey];
        return {
          ...cur,
          swaps,
          pendingPain: null,
          // The old exercise's adjusted loads must not carry over to the new one.
          nextLoads: Object.fromEntries(
            Object.entries(cur.nextLoads).filter(([k]) => !k.startsWith(`${itemKey}:`)),
          ),
        };
      },
      async (next) => {
        if (!report) return saveActiveSession(next);
        await enqueue(report, async (db) => {
          await db.activeSession.put(next, "current");
        });
      },
    );
  }

  const reduceFrom = kg ?? suggested;
  const reduceStep = current?.view.kind === "external" ? current.view.ex?.incrementKg : undefined;
  // Only ever lower the load: at the lightest step 90% rounds to 0 (or to the same load), and
  // then "Giảm 10%" is not offered at all.
  const reduceTo =
    reduceFrom !== null && reduceStep !== undefined
      ? roundToIncrement(reduceFrom * PAIN_LOAD_FACTOR, reduceStep, "down")
      : null;
  const canReduce =
    reduceTo !== null && reduceFrom !== null && reduceTo > 0 && reduceTo < reduceFrom;

  async function onReduce() {
    if (!key || reduceTo === null || reduceFrom === null || !canReduce) return;
    const to = reduceTo;
    setSheet(null);
    setForm({ ...f, kg: formatKg(to) });
    await update((cur) => ({
      ...cur,
      nextLoads: {
        ...cur.nextLoads,
        [key]: {
          loadKg: to,
          from: reduceFrom,
          manual: false,
          // Pain lowered it, not autoregulation: the sheet explains the pain light.
          reason:
            cur.pendingPain === null
              ? { ruleId: "pain.light" }
              : { ruleId: "pain.light", params: { pain: cur.pendingPain } },
        },
      },
    }));
  }

  /** Queues the op that ends this session, drops it and its cached plan, and goes to Hôm nay. */
  async function endSession(op: SyncOp) {
    // A save still queued must not land after the delete and bring the session back. The catch
    // is a guard: a link never rejects, and ending must work even if one did.
    await queue.current.catch(() => {});
    // A pain picked after the last "Xong hiệp" is logged before the session ends, not dropped.
    const report = painReport(latest.current);
    await enqueue(report ? [report, op] : op, async (db) => {
      await db.activeSession.delete("current");
      await db.cachedPlan.delete("next");
    });
    // Offline the refresh below fails: without this, the next session would measure against the
    // old records (or none). Every exercise's best counts, celebrated or not (a first time, or a
    // later set just short of a new record). A failure only costs that, so it never blocks leaving.
    await storeRecords(bestsFrom(exerciseById, latest.current.logs)).catch(() => {});
    // Reset, not invalidate: offline the refetch fails and would keep showing this session.
    await queryClient.resetQueries({ queryKey: nextSessionQueryOptions.queryKey });
    void queryClient.invalidateQueries({ queryKey: statsQueryOptions.queryKey });
    void queryClient.invalidateQueries({ queryKey: ["week"] });
    void queryClient.invalidateQueries({ queryKey: ["progress"] });
    void refreshRecords(); // pushes this session first; offline it keeps the stored records
    await navigate({ to: "/" });
  }

  const onEmergencyStop = () =>
    endSession({
      op: "session.abandon",
      id: a.sessionId,
      at: new Date().toISOString(),
      reason: "emergency",
    });

  const onFinish = (answers: FinishAnswers) =>
    endSession({
      op: "session.finish",
      id: a.sessionId,
      finishedAt: new Date().toISOString(),
      ...answers,
    });

  const lastLog = a.logs.at(-1);
  const restSec = a.plan.exercises.find((e) => e.itemKey === lastLog?.itemKey)?.restSec;
  const swapOptions = current ? swapChoices(a, current.view) : [];
  const reduceNote = canReduce
    ? null
    : current?.view.kind !== "external"
      ? "Bài này không mang tạ, hãy bấm Đổi bài."
      : reduceFrom === null
        ? "Chưa có mức tạ để giảm. Nhập mức tạ hoặc bấm Đổi bài."
        : "Đã ở mức tạ nhẹ nhất của bài này, hãy bấm Đổi bài.";

  return (
    <>
      <Page>
        {/* Opaque, as TabPage's bar: scrolled sets never show under the clock and the title. */}
        <Navbar title={<h1>{a.plan.nameVi}</h1>} colors={{ bgIos: "bg-bg" }} />
        <ExerciseStrip a={a} currentKey={current?.view.item.itemKey ?? null} />
        {a.plan.exercises.map((item) => {
          const view = viewOf(a, item);
          const name = view.ex?.nameVi ?? view.exerciseId;
          const isCurrent = current?.view.item.itemKey === item.itemKey;
          return (
            <section key={item.itemKey} className="my-6">
              <div className="flex items-center justify-between gap-4 px-4">
                <h2 className="text-[20px] leading-[25px] font-bold">{name}</h2>
                <button
                  type="button"
                  aria-label={`Cách Forge xếp bài ${name}`}
                  className="-my-2 shrink-0 px-2 py-3 text-ink underline"
                  onClick={() =>
                    setWhy(view.swappedFrom === null ? item.reasons : swapReasons(view))
                  }
                >
                  Cách Forge xếp bài
                </button>
              </div>
              {isCurrent && (
                <div className="mt-2 space-y-1 px-4">
                  <ExerciseImages exerciseId={view.exerciseId} size="lg" />
                  <VideoLink exerciseId={view.exerciseId} />
                </div>
              )}
              {isCurrent && (
                <div className="mt-2 flex gap-2 px-4">
                  <Button rounded outline className="min-h-11" onClick={() => setSheet("swap")}>
                    Đổi bài
                  </Button>
                  <Button rounded outline className="min-h-11" onClick={() => setSheet("pain")}>
                    Báo đau
                  </Button>
                </div>
              )}
              <ul className="mx-4 mt-2 rounded-[20px] bg-card">
                {item.sets.map((_, i) => {
                  const k = setKey(item.itemKey, i);
                  const log = logOf(a, item.itemKey, i);
                  const planned = view.setAt(i);
                  const next = a.nextLoads[k];
                  return (
                    <SetRow
                      key={k}
                      index={i}
                      planned={planned}
                      kind={view.kind}
                      loadKg={next?.loadKg ?? planned.loadKg}
                      adjustedFrom={next?.from ?? null}
                      adjustReason={next?.reason}
                      done={log}
                      form={k === key ? { value: f, onChange: onForm, onDone, canDone } : undefined}
                      onWhy={setWhy}
                    />
                  );
                })}
              </ul>
            </section>
          );
        })}
        <Block className="space-y-3">
          {error && (
            <p role="alert" className="text-center">
              {error}
            </p>
          )}
          {!current && <p className="text-center">Đã xong mọi hiệp.</p>}
          <Button rounded large onClick={() => setSheet("finish")}>
            Kết thúc buổi
          </Button>
        </Block>
        {/* Room for the fixed bar, so nothing on the page ends up under it. */}
        <div aria-hidden style={{ height: BAR_SPACE }} />
        {sheet === "swap" && (
          <SwapSheet
            options={swapOptions}
            plannedId={current?.view.item.exerciseId}
            onPick={onSwap}
            onClose={() => setSheet(null)}
          />
        )}
        {sheet === "finish" && (
          <FinishSheet records={a.newRecords} onSave={onFinish} onClose={() => setSheet(null)} />
        )}
        {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
        {sheet === "pain" && (
          <PainSheet
            value={a.pendingPain}
            canReduce={canReduce}
            reduceNote={reduceNote}
            onPick={(level) => void update((cur) => ({ ...cur, pendingPain: level }))}
            onSwap={() => setSheet("swap")}
            onReduce={onReduce}
            onClose={() => setSheet(null)}
          />
        )}
      </Page>
      {/* Always in reach on a phone, wherever the list is scrolled: the rest countdown and the
          emergency stop. Below the sheets (z-40), so an open sheet covers it. */}
      <div className="fixed inset-x-0 bottom-0 z-30 space-y-2 border-t border-separator bg-bg px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {a.restStartedAt !== null && restSec !== undefined && (
          <RestTimer
            key={a.restStartedAt}
            startedAt={a.restStartedAt}
            restSec={restSec}
            onSkip={() => void update((cur) => ({ ...cur, restStartedAt: null }))}
          />
        )}
        <EmergencyStop onStop={onEmergencyStop} />
      </div>
      <RecordCelebration text={celebration} onClose={hideCelebration} />
    </>
  );
}
