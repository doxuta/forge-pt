import { exerciseById } from "@forge/content";
import {
  adjustNextSetLoad,
  bestOf,
  bestsFrom,
  type Exercise,
  formatNumberVi as formatKg,
  isNewRecord,
  parseKg,
  type Reason,
  roundToIncrement,
  type SyncOp,
} from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Actions,
  ActionsButton,
  ActionsGroup,
  ActionsLabel,
  Block,
  Button,
  Navbar,
  Page,
} from "konsta/react";
import { useCallback, useRef, useState } from "react";
import { saveActiveSession } from "../data/activeSession.ts";
import { type ActiveSession, currentDb, type SessionRecord, type UserDb } from "../data/db.ts";
import { enqueue } from "../data/outbox.ts";
import { getRecord, refreshRecords, storeRecords } from "../data/records.ts";
import { statsQueryOptions } from "../data/stats.ts";
import { unlockAudio } from "../lib/beep.ts";
import { CHOICE } from "../lib/classes.ts";
import {
  doneCount,
  firstOpen,
  type ItemView,
  itemDone,
  logOf,
  type SetRef,
  SWAP_TARGET_RIR,
  setKey,
  totals,
  unloggedCount,
  viewOf,
} from "../lib/sessionView.ts";
import { requestWakeLock } from "../lib/wakeLock.ts";
import { BackLink } from "./BackLink.tsx";
import { EmergencyStop } from "./EmergencyStop.tsx";
import { ExerciseGuideSheet } from "./ExerciseGuide.tsx";
import { ExerciseImages } from "./ExerciseImages.tsx";
import { type FinishAnswers, FinishSheet } from "./FinishSheet.tsx";
import { type UndoNote, UndoToast } from "./food/UndoToast.tsx";
import { CheckCircleFillIcon, CircleIcon } from "./icons.tsx";
import { nextSessionQueryOptions } from "./NextSessionCard.tsx";
import { PainSheet } from "./PainSheet.tsx";
import { RecordCelebration, recordLine } from "./RecordCelebration.tsx";
import { RestTimer } from "./RestTimer.tsx";
import { type SetForm, SetRow } from "./SetRow.tsx";
import { SwapSheet } from "./SwapSheet.tsx";
import { WhySheet } from "./WhySheet.tsx";

const PAIN_LOAD_FACTOR = 0.9; // "Giảm 10%"

/** Height of the fixed bar (and the page spacer under the list); the root toasts sit above it. */
export const BAR_SPACE = "calc(9rem + env(safe-area-inset-bottom))";

const HH_MM = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

const parseReps = (text: string) => {
  const t = text.trim();
  return /^\d{1,3}$/.test(t) && Number(t) <= 100 ? Number(t) : null;
};

type Log = ActiveSession["logs"][number];

/**
 * A pain picked but not yet on a set, as its own set.log on the exercise it was felt on: a warm-up
 * entry with no load and 0 reps, so it flags the muscles and holds that lift without counting as
 * a set. It is queued only, never added to `logs` (it would mark a set done).
 */
function painReport(cur: ActiveSession, at: SetRef | null): SyncOp | null {
  if (cur.pendingPain === null) return null;
  const ref = at && !logOf(cur, at.itemKey, at.index) ? at : firstOpen(cur);
  const item = ref && cur.plan.exercises.find((e) => e.itemKey === ref.itemKey);
  const last = cur.logs.at(-1);
  const where =
    ref && item
      ? {
          exerciseId: viewOf(cur, item).exerciseId,
          setIndex: ref.index,
          swappedFrom: viewOf(cur, item).swappedFrom,
        }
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
 * Records this session holds against the stored records (as they were when it started: the
 * stored ones are only raised once it ends), one per exercise, recomputed from all its sets so an
 * edit or a delete moves them. Works offline.
 */
async function sessionRecords(logs: Log[]): Promise<SessionRecord[]> {
  const out: SessionRecord[] = [];
  for (const id of new Set(logs.map((l) => l.exerciseId))) {
    const ex = exerciseById(id);
    const best =
      ex &&
      bestOf(
        ex,
        logs.filter((l) => l.exerciseId === id),
      );
    if (!best) continue;
    const stored = await getRecord(id).catch(() => undefined);
    if (stored && isNewRecord(stored, best)) out.push({ ...best, previous: stored.value });
  }
  return out;
}

/** "Tìm hiểu thêm" for a swapped item: the swap and its recalibration, not the planned lift's reasons. */
function swapReasons(view: ItemView): Reason[] {
  const swap: Reason = { ruleId: "swap.ranked" };
  if (view.kind === "plyo") return [swap, { ruleId: "plyo.block" }];
  const rir: Reason = { ruleId: "rir.target", params: { rir: SWAP_TARGET_RIR } };
  return view.kind === "external" ? [swap, { ruleId: "calibration.first_set" }, rir] : [swap, rir];
}

/** Autoregulates the set after `index` from a logged one, unless that set is logged or set by hand. */
function adjustAfter(cur: ActiveSession, view: ItemView, index: number, log: Log) {
  const nextLoads = { ...cur.nextLoads };
  const planned = view.setAt(index);
  const nextKey = setKey(view.item.itemKey, index + 1);
  if (
    view.ex &&
    log.loadKg !== null &&
    log.rir !== null &&
    planned.targetRir !== null &&
    index + 1 < view.item.sets.length &&
    !logOf(cur, view.item.itemKey, index + 1) &&
    !nextLoads[nextKey]?.manual
  ) {
    const to = adjustNextSetLoad(
      log.loadKg,
      planned.targetRir,
      log.rir,
      log.reps,
      view.ex.incrementKg,
    );
    nextLoads[nextKey] = { loadKg: to, from: to === log.loadKg ? null : log.loadKg, manual: false };
  }
  return nextLoads;
}

/**
 * Where this screen's copy of the session lives: "current" while in progress, "last" for the last
 * session finished on this device, null for one read from the server only (edits are queued, the
 * screen keeps its own copy).
 */
export type SessionStore = "current" | "last" | null;

async function putCopy(db: UserDb, store: SessionStore, next: ActiveSession) {
  if (store === null) return;
  // "last" may have moved on to a newer session meanwhile: never overwrite it with this one.
  if (store === "last" && (await db.activeSession.get("last"))?.sessionId !== next.sessionId)
    return;
  await db.activeSession.put(next, store);
}

type Props = {
  active: ActiveSession;
  onChange: (next: ActiveSession) => void;
  store: SessionStore;
  /**
   * "live": the session being done (rest timer, emergency stop, Kết thúc). "review": a finished
   * one, its sets still editable on its own day.
   */
  mode: "live" | "review";
  /** Review: false once the session's day is over (everything read only). */
  editable?: boolean;
  /** Review: the records it set, from the server when it answered. */
  records?: SessionRecord[];
  /** Review: runs after each saved change (refresh what the change moves). */
  onSaved?: () => void;
  /** Review: "Mở lại buổi", for a done session on its own day. */
  onReopen?: () => Promise<void>;
};

export function SessionPlayer({
  active: a,
  onChange,
  store,
  mode,
  editable = true,
  records,
  onSaved,
  onReopen,
}: Props) {
  const live = mode === "live";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<"swap" | "pain" | "finish" | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [guide, setGuide] = useState<string | null>(null);
  const [why, setWhy] = useState<Reason[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [note, setNote] = useState<UndoNote | null>(null);
  const hideCelebration = useCallback(() => setCelebration(null), []);

  // The set whose editor is open: picked by a tap, else (live) the first one still to do.
  const [picked, setPicked] = useState<SetRef | null | undefined>(undefined);
  const open = !editable ? null : picked !== undefined ? picked : live ? firstOpen(a) : null;
  const openItem = open && a.plan.exercises.find((e) => e.itemKey === open.itemKey);
  const openView = openItem ? viewOf(a, openItem) : null;
  const openLog = open ? logOf(a, open.itemKey, open.index) : undefined;
  const key = open ? setKey(open.itemKey, open.index) : null;
  const suggested =
    open && openView && !openLog
      ? (a.nextLoads[key as string]?.loadKg ?? openView.setAt(open.index).loadKg)
      : null;

  // Inputs of the open set; they start over when the set, its exercise or its log changes.
  const formKey = open && openView ? `${key}:${openView.exerciseId}:${openLog?.id ?? "new"}` : null;
  const fresh = openLog
    ? {
        key: formKey,
        kg: openLog.loadKg === null ? "" : formatKg(openLog.loadKg),
        reps: String(openLog.reps),
        rir: openLog.rir,
      }
    : { key: formKey, kg: suggested === null ? "" : formatKg(suggested), reps: "", rir: null };
  const [form, setForm] = useState<SetForm & { key: string | null }>(fresh);
  const f = form.key === formKey ? form : fresh;
  if (form.key !== formKey) setForm(f);

  const kg = parseKg(f.kg);
  const reps = parseReps(f.reps);
  const kind = openView?.kind;
  // RIR is required for loaded sets (owner decision 2026-10-29); bodyweight sets keep it optional
  // and plyo sets have none.
  const canSave =
    !busy && reps !== null && (kind !== "external" || (kg !== null && f.rir !== null));

  // Every change starts from the newest saved state, not this render's snapshot (a tap can
  // land before the previous save re-renders), and writes run one at a time in tap order.
  // The ref only moves after a write succeeds, so a failed write is never built upon.
  // Each link catches its own failure (change or write), so the queue never stays rejected.
  const latest = useRef(a);
  const queue = useRef<Promise<void>>(Promise.resolve());

  function update(
    change: (cur: ActiveSession) => ActiveSession | null | Promise<ActiveSession | null>,
    write: (next: ActiveSession) => Promise<void>,
    failText = "Không lưu được. Thử lại.",
  ): Promise<boolean> {
    let saved = false;
    queue.current = queue.current.then(async () => {
      try {
        const next = await change(latest.current);
        if (!next) return;
        await write(next);
        latest.current = next;
        onChange(next);
        saved = true;
      } catch {
        setError(failText);
      }
    });
    return queue.current.then(() => {
      if (saved) onSaved?.();
      return saved;
    });
  }

  /** Writes the copy alone (no op): ticks, typed loads, the rest timer. */
  const keep = (next: ActiveSession) =>
    store === "current"
      ? saveActiveSession(next)
      : store === "last"
        ? putCopy(currentDb(), "last", next)
        : Promise.resolve();

  /** Queues `ops` and writes the copy in the same transaction. */
  const queued = (ops: SyncOp | SyncOp[]) => (next: ActiveSession) =>
    enqueue(ops, (db) => putCopy(db, store, next));

  function onForm(next: SetForm) {
    setForm({ ...next, key: formKey });
    const typed = parseKg(next.kg);
    // A load the user typed for a set to do is kept as theirs: autoregulation never overwrites it.
    if (live && key && !openLog && next.kg !== f.kg && typed !== null && typed !== suggested) {
      void update(
        (cur) => ({
          ...cur,
          nextLoads: { ...cur.nextLoads, [key]: { loadKg: typed, from: null, manual: true } },
        }),
        keep,
      );
    }
  }

  async function onDone() {
    // Still inside the tap: re-arm audio for the rest beep and keep the screen on.
    if (live) {
      void unlockAudio();
      void requestWakeLock();
    }
    if (reps === null || !canSave || !open) return;
    const target = open;
    let op: SyncOp | undefined;
    let celebrate: SessionRecord | null = null;
    setBusy(true);
    setError(null);
    const saved = await update(
      async (cur) => {
        // Built from the latest state, so a pain picked a moment ago is on this log. A set
        // already logged (double tap) or swapped since this render is left alone.
        const item = cur.plan.exercises.find((e) => e.itemKey === target.itemKey);
        if (!item || logOf(cur, target.itemKey, target.index)) return null;
        const view = viewOf(cur, item);
        if (`${setKey(target.itemKey, target.index)}:${view.exerciseId}:new` !== formKey)
          return null;
        const log: Log = {
          id: crypto.randomUUID(),
          sessionId: cur.sessionId,
          exerciseId: view.exerciseId,
          setIndex: target.index,
          loadKg: view.kind === "external" ? kg : null,
          reps,
          rir: view.kind === "plyo" ? null : f.rir,
          pain: cur.pendingPain,
          isWarmup: false,
          completedAt: new Date().toISOString(),
          swappedFrom: view.swappedFrom,
          itemKey: target.itemKey,
        };
        const { itemKey: _, ...sent } = log;
        op = { op: "set.log", ...sent };
        const logs = [...cur.logs, log];
        // Autoregulate the next set from the planned target RIR (it already holds deload,
        // return from a break and swap calibration), unless the user set that load by hand.
        const nextLoads = adjustAfter(cur, view, target.index, log);
        let newRecords = cur.newRecords;
        if (live) {
          // A personal best, from the stored records only (works offline). Celebrated again only
          // above the level just celebrated.
          newRecords = await sessionRecords(logs);
          const before = cur.newRecords?.find((r) => r.exerciseId === view.exerciseId);
          const after = newRecords.find((r) => r.exerciseId === view.exerciseId);
          if (after && (!before || isNewRecord(before, after)))
            celebrate = { ...after, previous: before?.value ?? after.previous };
        }
        return {
          ...cur,
          logs,
          nextLoads,
          pendingPain: null,
          restStartedAt: live ? Date.now() : cur.restStartedAt,
          ...(newRecords && { newRecords }),
        };
      },
      (next) => (op ? queued(op)(next) : Promise.resolve()),
      "Không lưu được hiệp. Thử lại.",
    );
    setBusy(false);
    if (saved) setPicked(live ? undefined : null);
    // Only for a set that was saved.
    if (saved && celebrate) setCelebration(`Kỷ lục mới: ${recordLine(celebrate)}`);
  }

  async function onEdit() {
    if (reps === null || !canSave || !openLog || !openItem) return;
    const id = openLog.id;
    let op: SyncOp | undefined;
    setBusy(true);
    setError(null);
    const saved = await update(
      async (cur) => {
        const log = cur.logs.find((l) => l.id === id);
        const item = cur.plan.exercises.find((e) => e.itemKey === log?.itemKey);
        if (!log || !item) return null;
        const view = viewOf(cur, item);
        const patched: Log = {
          ...log,
          loadKg: view.kind === "external" ? kg : null,
          reps,
          rir: view.kind === "plyo" ? null : f.rir,
        };
        op = {
          op: "set.edit",
          id: crypto.randomUUID(),
          setId: id,
          loadKg: patched.loadKg,
          reps: patched.reps,
          rir: patched.rir,
          at: new Date().toISOString(),
        };
        const logs = cur.logs.map((l) => (l.id === id ? patched : l));
        return {
          ...cur,
          logs,
          // The next set's suggestion follows the corrected numbers, as if they were logged.
          nextLoads: adjustAfter({ ...cur, logs }, view, log.setIndex, patched),
          ...(live && { newRecords: await sessionRecords(logs) }),
        };
      },
      (next) => (op ? queued(op)(next) : Promise.resolve()),
      "Không lưu được thay đổi. Thử lại.",
    );
    setBusy(false);
    if (saved) setPicked(live ? undefined : null);
  }

  async function onDelete() {
    if (!openLog || !openView) return;
    const removed = openLog;
    const name = openView.ex?.nameVi ?? openView.exerciseId;
    const saved = await update(
      async (cur) => {
        const logs = cur.logs.filter((l) => l.id !== removed.id);
        return { ...cur, logs, ...(live && { newRecords: await sessionRecords(logs) }) };
      },
      queued({
        op: "set.delete",
        id: crypto.randomUUID(),
        setId: removed.id,
        at: new Date().toISOString(),
      }),
      "Không xoá được hiệp. Thử lại.",
    );
    if (!saved) return;
    setPicked(live ? undefined : null);
    const { itemKey: _, ...sent } = removed;
    setNote({
      text: `Đã xoá hiệp ${removed.setIndex + 1} – ${name}.`,
      // The same set.log again (same id and time): the server inserts it back.
      undo: () =>
        update(
          async (cur) => {
            if (cur.logs.some((l) => l.id === removed.id)) return null;
            const logs = [...cur.logs, removed].sort((x, y) =>
              x.completedAt.localeCompare(y.completedAt),
            );
            return { ...cur, logs, ...(live && { newRecords: await sessionRecords(logs) }) };
          },
          queued({ op: "set.log", ...sent }),
        ),
    });
  }

  function toggleTick(itemKey: string) {
    void update((cur) => {
      const item = cur.plan.exercises.find((e) => e.itemKey === itemKey);
      if (!item) return null;
      return { ...cur, ticks: { ...cur.ticks, [itemKey]: !itemDone(cur, item) } };
    }, keep);
    // A set picked in an exercise just ticked off moves on to the next one to do.
    if (open?.itemKey === itemKey) setPicked(undefined);
  }

  async function onSwap(exerciseId: string) {
    if (!openView || !open) return;
    const target = open;
    const { itemKey, exerciseId: plannedId } = openView.item;
    setSheet(null);
    let report: SyncOp | null = null;
    await update(
      (cur) => {
        // Pain felt on the exercise being replaced is logged on it now, never on the new one.
        report = painReport(cur, target);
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
      (next) => (report ? queued(report)(next) : keep(next)),
    );
  }

  const reduceFrom = kg ?? suggested;
  const reduceStep =
    openView?.kind === "external" && !openLog ? openView.ex?.incrementKg : undefined;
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
    await update(
      (cur) => ({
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
      }),
      keep,
    );
  }

  /**
   * Queues the op that ends this session, keeps it under "last" (for review and same-day edits),
   * drops the cached plan, and goes to Hôm nay.
   */
  async function endSession(op: SyncOp, status: "done" | "abandoned", finishedAt: string) {
    // A save still queued must not land after the move and bring the session back. The catch
    // is a guard: a link never rejects, and ending must work even if one did.
    await queue.current.catch(() => {});
    const cur = latest.current;
    // A pain picked after the last "Xong hiệp" is logged before the session ends, not dropped.
    const report = painReport(cur, open);
    await enqueue(report ? [report, op] : op, async (db) => {
      await db.activeSession.put(
        { ...cur, status, finishedAt, pendingPain: null, restStartedAt: null },
        "last",
      );
      await db.activeSession.delete("current");
      await db.cachedPlan.delete("next");
    });
    // Offline the refresh below fails: without this, the next session would measure against the
    // old records (or none). Every exercise's best counts, celebrated or not (a first time, or a
    // later set just short of a new record). A failure only costs that, so it never blocks leaving.
    await storeRecords(bestsFrom(exerciseById, cur.logs)).catch(() => {});
    // Reset, not invalidate: offline the refetch fails and would keep showing this session.
    await queryClient.resetQueries({ queryKey: nextSessionQueryOptions.queryKey });
    void queryClient.invalidateQueries({ queryKey: statsQueryOptions.queryKey });
    void queryClient.invalidateQueries({ queryKey: ["week"] });
    void queryClient.invalidateQueries({ queryKey: ["progress"] });
    void queryClient.invalidateQueries({ queryKey: ["sessions", "today"] });
    void refreshRecords(); // pushes this session first; offline it keeps the stored records
    await navigate({ to: "/" });
  }

  const onEmergencyStop = () => {
    const at = new Date().toISOString();
    return endSession(
      { op: "session.abandon", id: a.sessionId, at, reason: "emergency" },
      "abandoned",
      at,
    );
  };

  const onFinish = (answers: FinishAnswers) => {
    const finishedAt = new Date().toISOString();
    return endSession(
      { op: "session.finish", id: a.sessionId, finishedAt, ...answers },
      "done",
      finishedAt,
    );
  };

  const lastLog = a.logs.at(-1);
  const restSec = a.plan.exercises.find((e) => e.itemKey === lastLog?.itemKey)?.restSec;
  const swapOptions = openView ? swapChoices(a, openView) : [];
  const reduceNote = canReduce
    ? null
    : openView?.kind !== "external"
      ? "Bài này không mang tạ, hãy bấm Đổi bài."
      : reduceFrom === null
        ? "Chưa có mức tạ để giảm. Nhập mức tạ hoặc bấm Đổi bài."
        : "Đã ở mức tạ nhẹ nhất của bài này, hãy bấm Đổi bài.";
  const left = unloggedCount(a);
  const sum = totals(a);
  const shownRecords = records ?? a.newRecords ?? [];
  const minutes = a.finishedAt
    ? Math.round((Date.parse(a.finishedAt) - Date.parse(a.startedAt)) / 60_000)
    : null;

  return (
    <>
      <Page>
        {/* Transparent, as TabPage's bar: its inline title fades in under the scroll edge. */}
        <Navbar
          transparent
          title={<span aria-hidden="true">{a.plan.nameVi}</span>}
          left={<BackLink />}
          right={
            live && (
              // A word, not a glyph, on purpose: ending is the one action of this bar. It always
              // asks first, so a stray tap never ends the session.
              <button
                type="button"
                aria-label="Kết thúc buổi"
                className="glass flex h-11 items-center rounded-full px-4 t-head text-ink"
                onClick={() => setConfirmEnd(true)}
              >
                Kết thúc
              </button>
            )
          }
          colors={{ bgIos: "bg-bg" }}
        />
        <div className="px-[calc(var(--margin)+4px)] pt-3 t-sub text-text-2">
          <h1 className="t-large text-text">{a.plan.nameVi}</h1>
          <p className="mt-1">{`${doneCount(a)}/${a.plan.exercises.length} bài xong`}</p>
          {a.finishedAt && (
            <p>
              {`${a.status === "abandoned" ? "Đã dừng" : "Đã kết thúc"} lúc ${HH_MM.format(Date.parse(a.finishedAt))}`}
              {minutes !== null && ` · ${minutes} phút`}
            </p>
          )}
          {!live && (
            <p>{`${sum.sets} hiệp · tổng ${formatKg(Math.round(sum.volumeKg))} kg đã nâng`}</p>
          )}
          {!live && !editable && <p>Buổi đã qua ngày nên chỉ xem được, không sửa được.</p>}
        </div>
        {!live && shownRecords.length > 0 && (
          <section className="px-[calc(var(--margin)+16px)] pt-4">
            <h2 className="t-head">Kỷ lục buổi này</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {shownRecords.map((r) => (
                <li key={r.exerciseId}>{recordLine(r)}</li>
              ))}
            </ul>
          </section>
        )}
        {a.plan.exercises.map((item) => {
          const view = viewOf(a, item);
          const name = view.ex?.nameVi ?? view.exerciseId;
          const done = itemDone(a, item);
          const isOpen = open?.itemKey === item.itemKey;
          return (
            <section key={item.itemKey} aria-label={name} className="mt-8">
              <div className="flex items-center gap-3 px-[calc(var(--margin)+16px)]">
                {editable ? (
                  <button
                    type="button"
                    aria-pressed={done}
                    aria-label={`Xong bài – ${name}`}
                    onClick={() => toggleTick(item.itemKey)}
                    className="-m-2 flex size-11 shrink-0 items-center justify-center"
                  >
                    {done ? (
                      <CheckCircleFillIcon className="size-[26px] text-training" />
                    ) : (
                      <CircleIcon className="size-[26px] text-text-3" />
                    )}
                  </button>
                ) : (
                  done && <CheckCircleFillIcon className="size-[26px] shrink-0 text-training" />
                )}
                <h2 className="min-w-0 flex-1 t-title3">{name}</h2>
              </div>
              <div className="mt-2 flex gap-3 px-[calc(var(--margin)+16px)]">
                <ExerciseImages
                  exerciseId={view.exerciseId}
                  size="loop"
                  className="w-40 shrink-0"
                />
                <div className="flex flex-col items-start">
                  <button
                    type="button"
                    aria-label={`Hướng dẫn – ${name}`}
                    className="min-h-11 t-body text-ink"
                    onClick={() => setGuide(view.exerciseId)}
                  >
                    Hướng dẫn
                  </button>
                  <button
                    type="button"
                    aria-label={`Cách Forge xếp bài ${name}`}
                    className="min-h-11 text-left t-body text-ink"
                    onClick={() =>
                      setWhy(view.swappedFrom === null ? item.reasons : swapReasons(view))
                    }
                  >
                    Cách Forge xếp bài
                  </button>
                </div>
              </div>
              {live && isOpen && (
                <div className="mt-2 flex gap-2 px-[var(--margin)]">
                  <Button
                    rounded
                    tonal
                    colors={CHOICE}
                    className="min-h-11"
                    onClick={() => setSheet("swap")}
                  >
                    Đổi bài
                  </Button>
                  <Button
                    rounded
                    tonal
                    colors={CHOICE}
                    className="min-h-11"
                    onClick={() => setSheet("pain")}
                  >
                    Báo đau
                  </Button>
                </div>
              )}
              <ul className="mx-[var(--margin)] mt-3 overflow-hidden rounded-3xl bg-card">
                {item.sets.map((_, i) => {
                  const k = setKey(item.itemKey, i);
                  const log = logOf(a, item.itemKey, i);
                  const planned = view.setAt(i);
                  const next = a.nextLoads[k];
                  const formOpen = k === key;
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
                      onOpen={
                        editable
                          ? () => setPicked(formOpen ? null : { itemKey: item.itemKey, index: i })
                          : undefined
                      }
                      form={
                        formOpen
                          ? {
                              value: f,
                              onChange: onForm,
                              onSave: log ? onEdit : onDone,
                              canSave,
                              ...(log && { onDelete }),
                            }
                          : undefined
                      }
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
          {live && left === 0 && <p className="text-center">Đã xong mọi hiệp.</p>}
          {onReopen && <ReopenButton onReopen={onReopen} />}
        </Block>
        {/* Room for the fixed bar, so nothing on the page ends up under it. */}
        {live && <div aria-hidden style={{ height: BAR_SPACE }} />}
        {sheet === "swap" && (
          <SwapSheet
            options={swapOptions}
            plannedId={openView?.item.exerciseId}
            onPick={onSwap}
            onClose={() => setSheet(null)}
          />
        )}
        {sheet === "finish" && (
          <FinishSheet records={a.newRecords} onSave={onFinish} onClose={() => setSheet(null)} />
        )}
        {guide && <ExerciseGuideSheet exerciseId={guide} onClose={() => setGuide(null)} />}
        {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
        {sheet === "pain" && (
          <PainSheet
            value={a.pendingPain}
            canReduce={canReduce}
            reduceNote={reduceNote}
            onPick={(level) => void update((cur) => ({ ...cur, pendingPain: level }), keep)}
            onSwap={() => setSheet("swap")}
            onReduce={onReduce}
            onClose={() => setSheet(null)}
          />
        )}
        {confirmEnd && (
          // Asked before the finish questions, so a stray tap never ends the session.
          <Actions
            opened
            onBackdropClick={() => setConfirmEnd(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Kết thúc buổi tập"
          >
            <ActionsGroup>
              <ActionsLabel>
                {left === 0
                  ? "Lưu buổi tập hôm nay?"
                  : `Kết thúc buổi tập? Còn ${left} hiệp chưa ghi.`}
              </ActionsLabel>
              <ActionsButton
                bold
                onClick={() => {
                  setConfirmEnd(false);
                  setSheet("finish");
                }}
              >
                Kết thúc và lưu
              </ActionsButton>
            </ActionsGroup>
            <ActionsGroup>
              <ActionsButton onClick={() => setConfirmEnd(false)}>Tập tiếp</ActionsButton>
            </ActionsGroup>
          </Actions>
        )}
      </Page>
      {live && (
        // Always in reach on a phone, wherever the list is scrolled: the rest countdown and the
        // emergency stop. Below the sheets (z-40), so an open sheet covers it.
        <div className="glass fixed inset-x-[var(--margin)] bottom-[max(8px,env(safe-area-inset-bottom))] z-30 space-y-1 rounded-[28px] px-4 py-1">
          {a.restStartedAt !== null && restSec !== undefined && (
            <RestTimer
              key={a.restStartedAt}
              startedAt={a.restStartedAt}
              restSec={restSec}
              onSkip={() => void update((cur) => ({ ...cur, restStartedAt: null }), keep)}
            />
          )}
          <EmergencyStop onStop={onEmergencyStop} />
        </div>
      )}
      {live && <RecordCelebration text={celebration} onClose={hideCelebration} />}
      <UndoToast note={note} onDone={() => setNote(null)} />
    </>
  );
}

function ReopenButton({ onReopen }: { onReopen: () => Promise<void> }) {
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  return (
    <>
      <Button
        rounded
        large
        tonal
        disabled={status === "busy"}
        onClick={async () => {
          setStatus("busy");
          try {
            await onReopen();
          } catch {
            setStatus("error");
          }
        }}
      >
        Mở lại buổi
      </Button>
      {status === "error" && (
        <p role="alert" className="text-center">
          Không mở lại được. Có thể đang có một buổi khác chưa kết thúc.
        </p>
      )}
    </>
  );
}
