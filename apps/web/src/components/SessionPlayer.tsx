import { exerciseById, GUIDE_FOOTER_VI, guideFor, imagesFor } from "@forge/content";
import {
  type AssistantSession,
  adjustNextSetLoad,
  bestOf,
  bestsFrom,
  type Exercise,
  isLowerPlyo,
  isNewRecord,
  localDate,
  parseKg,
  type Reason,
  roundToIncrement,
  type SyncOp,
  sessionMinutes,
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
import { useCallback, useEffect, useRef, useState } from "react";
import { canCancel, cancelSession, saveActiveSession } from "../data/activeSession.ts";
import { type ActiveSession, currentDb, type SessionRecord, type UserDb } from "../data/db.ts";
import { enqueue } from "../data/outbox.ts";
import { getRecord, refreshRecords, storeRecords } from "../data/records.ts";
import { statsQueryOptions } from "../data/stats.ts";
import { unlockAudio } from "../lib/beep.ts";
import { exName, locale, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import {
  activeAt,
  doneCount,
  finishOf,
  firstOpen,
  type ItemView,
  inSeconds,
  isFarOff,
  isIdle,
  itemDone,
  itemSkipped,
  kgText,
  lastSetAt,
  loadsAny,
  logOf,
  type PainAvoid,
  painAvoid,
  painSiteOf,
  refKgOf,
  type SetRef,
  SWAP_TARGET_RIR,
  setKey,
  settlePain,
  totals,
  unloggedCount,
  viewOf,
} from "../lib/sessionView.ts";
import { dayShort } from "../lib/today.ts";
import { requestWakeLock } from "../lib/wakeLock.ts";
import { AssistantButton, type AssistantSetAction, type SetQuestion } from "./AssistantSheet.tsx";
import { BackLink } from "./BackLink.tsx";
import { EmergencyStop } from "./EmergencyStop.tsx";
import { ExerciseCover, ExerciseImages } from "./ExerciseImages.tsx";
import { ExerciseVideo } from "./ExerciseVideo.tsx";
import { type FinishAnswers, FinishSheet } from "./FinishSheet.tsx";
import { type UndoNote, UndoToast } from "./food/UndoToast.tsx";
import {
  BandaidsIcon,
  CheckCircleFillIcon,
  ChevronRightIcon,
  CircleIcon,
  SwapIcon,
} from "./icons.tsx";
import { nextSessionQueryOptions } from "./NextSessionCard.tsx";
import { PainSheet } from "./PainSheet.tsx";
import { RecordCelebration, recordLine } from "./RecordCelebration.tsx";
import { RestTimer } from "./RestTimer.tsx";
import { type SetForm, SetRow } from "./SetRow.tsx";
import { SwapSheet } from "./SwapSheet.tsx";
import { GlassButton, GlassGroup, LinkRow, Section, TextRows } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

const PAIN_LOAD_FACTOR = 0.9; // "Giảm 10%"

/** The library card with the whole story: new vs long-standing pain, and what Forge does. */
const PAIN_TOPIC = "edu.safety.pain_report";

/**
 * Room for the fixed 56pt bar: its height, the gap under it (the safe area, at least 8pt) and 16pt
 * of air. The page spacer under the content has this height; the root toasts sit above it.
 */
export const BAR_SPACE = "calc(72px + max(8px, env(safe-area-inset-bottom)))";

const HH_MM = new Intl.DateTimeFormat(locale(), {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

const parseReps = (text: string) => {
  const v = text.trim();
  return /^\d{1,3}$/.test(v) && Number(v) <= 100 ? Number(v) : null;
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
    painKind: cur.pendingPainKind ?? null,
    painSite: painSiteOf(cur),
    isWarmup: true,
    completedAt: new Date().toISOString(),
  };
}

/** Why "Giảm 10%" cut the load: the long-standing-pain card for that answer, else the pain light. */
function painReason(cur: ActiveSession): Reason {
  const ruleId = cur.pendingPainKind === "chronic" ? "pain.chronic" : "pain.light";
  return cur.pendingPain === null ? { ruleId } : { ruleId, params: { pain: cur.pendingPain } };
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
  // New pain: nothing that loads the same joint or muscles is offered (a swap onto them is no swap).
  const avoid = painAvoid(a, view);
  return ids
    .filter((id) => id !== view.exerciseId && !inUse.has(id))
    .map((id) => exerciseById(id))
    .filter((ex) => ex !== undefined)
    .filter((ex) => !loadsAny(ex, avoid));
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
  // The jump block's card, or the upper-body drill's (spec §4.10): a swap keeps the region.
  if (view.kind === "plyo")
    return [swap, { ruleId: view.ex && !isLowerPlyo(view.ex) ? "plyo.upper" : "plyo.block" }];
  if (view.seconds) return [swap]; // no RIR and no calibration (spec §4.7)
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
    index + 1 < view.item.sets.length &&
    !logOf(cur, view.item.itemKey, index + 1) &&
    !nextLoads[nextKey]?.manual
  ) {
    // A carry has no RIR to adjust by (spec §4.7): its kg goes on to the next set as logged.
    const to =
      log.rir !== null && planned.targetRir !== null
        ? adjustNextSetLoad(log.loadKg, planned.targetRir, log.rir, log.reps, view.ex.incrementKg)
        : view.seconds
          ? log.loadKg
          : null;
    if (to !== null)
      nextLoads[nextKey] = {
        loadKg: to,
        from: to === log.loadKg ? null : log.loadKg,
        manual: false,
      };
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
   * one, its sets still editable for a while.
   */
  mode: "live" | "review";
  /** Review: false once the session's day is over (no set added or ticked, no reopening). */
  editable?: boolean;
  /** Review: false once its week is over (logged sets read only too). */
  setsEditable?: boolean;
  /** Review: the records it set, from the server when it answered. */
  records?: SessionRecord[];
  /** Review: runs after each saved change (refresh what the change moves). */
  onSaved?: () => void;
  /** Review: "Mở lại buổi", for a done session on its own day. */
  onReopen?: () => Promise<void>;
  /** The exercise whose page is open (`?bai=`), or none for the overview of the session. */
  bai?: string;
  /** Opens an exercise's page, or (undefined) goes back to the overview. */
  onBai: (itemKey: string | undefined, replace?: boolean) => void;
};

/** How long after "Bắt đầu" the bar offers "Huỷ buổi" instead of "Kết thúc". */
const STRAY_START_MS = 10 * 60_000;

export function SessionPlayer({
  active: a,
  onChange,
  store,
  mode,
  editable = true,
  setsEditable = editable,
  records,
  onSaved,
  onReopen,
  bai,
  onBai,
}: Props) {
  const live = mode === "live";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<"swap" | "pain" | "finish" | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  // A typed load far off the reference, asked about before it is saved.
  const [askKg, setAskKg] = useState<{ kg: number; ref: number } | null>(null);
  const [why, setWhy] = useState<Reason[] | null>(null);
  // The pain sheet's library card, open over it.
  const [learnPain, setLearnPain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [note, setNote] = useState<UndoNote | null>(null);
  const hideCelebration = useCallback(() => setCelebration(null), []);

  // The exercise whose page is open, and the set whose editor is open on it: picked by a tap, else
  // (live) the first one of this exercise still to do. Never a set of another exercise, so
  // logging out of order keeps the user's place.
  const viewItem = a.plan.exercises.find((e) => e.itemKey === bai);
  const viewView = viewItem ? viewOf(a, viewItem) : null;
  const [picked, setPicked] = useState<SetRef | null | undefined>(undefined);
  const nextIndex = viewItem
    ? viewItem.sets.findIndex((_, i) => !logOf(a, viewItem.itemKey, i))
    : -1;
  const firstOfItem: SetRef | null =
    viewItem && nextIndex !== -1 ? { itemKey: viewItem.itemKey, index: nextIndex } : null;
  const dflt = live ? firstOfItem : null;
  const want: SetRef | null = !viewItem
    ? null
    : picked === undefined
      ? dflt
      : picked && picked.itemKey === viewItem.itemKey
        ? picked
        : dflt;
  // A logged set opens while it can still be fixed, a set to do while sets can still be added.
  const open = want && (logOf(a, want.itemKey, want.index) ? setsEditable : editable) ? want : null;
  const openItem = open ? viewItem : undefined;
  const openView = open ? viewView : null;
  const openLog = open ? logOf(a, open.itemKey, open.index) : undefined;
  const key = open ? setKey(open.itemKey, open.index) : null;
  const suggested =
    open && openView && !openLog
      ? (a.nextLoads[key as string]?.loadKg ?? openView.setAt(open.index).loadKg)
      : null;
  // The other logs of the open set's exercise in this item, newest last.
  const earlier =
    open && openView
      ? a.logs.filter(
          (l) =>
            l.itemKey === open.itemKey &&
            l.exerciseId === openView.exerciseId &&
            l.id !== openLog?.id,
        )
      : [];

  // Inputs of the open set; they start over when the set, its exercise or its log changes. A set to
  // do starts with the reps of the last one logged; the first one with last time's reps on it at
  // this load (PlannedSet.lastReps), else the bottom of the range: the least that counts, and the
  // right number after a step up in load. RIR is still tapped on every set.
  const formKey = open && openView ? `${key}:${openView.exerciseId}:${openLog?.id ?? "new"}` : null;
  const plannedOpen = open && openView ? openView.setAt(open.index) : null;
  const startReps =
    earlier.at(-1)?.reps ?? plannedOpen?.lastReps ?? plannedOpen?.targetReps[0] ?? null;
  const fresh = openLog
    ? {
        key: formKey,
        kg: openLog.loadKg === null ? "" : kgText(openLog.loadKg),
        reps: String(openLog.reps),
        rir: openLog.rir,
      }
    : {
        key: formKey,
        kg: suggested === null ? "" : kgText(suggested),
        reps: startReps === null ? "" : String(startReps),
        rir: null,
      };
  const [form, setForm] = useState<SetForm & { key: string | null }>(fresh);
  const f = form.key === formKey ? form : fresh;
  if (form.key !== formKey) setForm(f);

  const kg = parseKg(f.kg);
  const reps = parseReps(f.reps);
  const kind = openView?.kind;
  // RIR is required for loaded sets (owner decision 2026-10-29); bodyweight sets keep it optional
  // and plyo sets and seconds (a carry) have none.
  const canSave =
    !busy &&
    reps !== null &&
    (kind !== "external" || (kg !== null && (f.rir !== null || openView?.seconds === true)));
  const refKg = open && openView ? refKgOf(openView, open.index, earlier) : null;
  // A logged load kept as it was (only reps or RIR edited) was settled already.
  const farOff =
    kind === "external" &&
    kg !== null &&
    kg !== openLog?.loadKg &&
    refKg !== null &&
    isFarOff(kg, refKg);

  // Every change starts from the newest saved state, not this render's snapshot (a tap can
  // land before the previous save re-renders), and writes run one at a time in tap order.
  // The ref only moves after a write succeeds, so a failed write is never built upon.
  // Each link catches its own failure (change or write), so the queue never stays rejected.
  const latest = useRef(a);
  const queue = useRef<Promise<void>>(Promise.resolve());

  function update(
    change: (cur: ActiveSession) => ActiveSession | null | Promise<ActiveSession | null>,
    write: (next: ActiveSession) => Promise<void>,
    failText = t("Không lưu được. Thử lại."),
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

  /**
   * Logs one set (the editor's "Xong hiệp" and Hỏi Forge). `form` is the editor's key: a set
   * swapped or edited since that render is left alone. Resolves true once saved.
   */
  async function logSet(
    target: SetRef,
    v: { kg: number | null; reps: number; rir: number | null },
    form: string | null,
  ): Promise<boolean> {
    let op: SyncOp | undefined;
    let celebrate: SessionRecord | null = null;
    const saved = await update(
      async (cur) => {
        // Built from the latest state, so a pain picked a moment ago is on this log. A set
        // already logged (double tap) or swapped since this render is left alone.
        const item = cur.plan.exercises.find((e) => e.itemKey === target.itemKey);
        if (!item || logOf(cur, target.itemKey, target.index)) return null;
        const view = viewOf(cur, item);
        if (
          form !== null &&
          `${setKey(target.itemKey, target.index)}:${view.exerciseId}:new` !== form
        )
          return null;
        const log: Log = {
          id: crypto.randomUUID(),
          sessionId: cur.sessionId,
          exerciseId: view.exerciseId,
          setIndex: target.index,
          loadKg: view.kind === "external" ? v.kg : null,
          reps: v.reps,
          rir: view.kind === "plyo" || view.seconds ? null : v.rir,
          pain: cur.pendingPain,
          painKind: cur.pendingPain === null ? null : (cur.pendingPainKind ?? null),
          painSite: painSiteOf(cur),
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
          ...settlePain(cur, view),
          restStartedAt: live ? Date.now() : cur.restStartedAt,
          ...(newRecords && { newRecords }),
        };
      },
      (next) => (op ? queued(op)(next) : Promise.resolve()),
      t("Không lưu được hiệp. Thử lại."),
    );
    // Only for a set that was saved.
    if (saved && celebrate)
      setCelebration(t("Kỷ lục mới: {line}", { line: recordLine(celebrate) }));
    return saved;
  }

  async function onDone() {
    // Still inside the tap: re-arm audio for the rest beep and keep the screen on.
    if (live) {
      void unlockAudio();
      void requestWakeLock();
    }
    if (reps === null || !canSave || !open) return;
    setBusy(true);
    setError(null);
    const saved = await logSet(open, { kg, reps, rir: f.rir }, formKey);
    setBusy(false);
    if (saved) afterSave();
  }

  /**
   * A set told to Hỏi Forge: the first set still to do of the exercise named, through the same
   * path as "Xong hiệp", far-off load question included (asked on the card; `confirmed` once
   * answered). Resolves with what went wrong, the question, or null once saved.
   */
  async function chatSet(
    s: AssistantSetAction,
    confirmed = false,
  ): Promise<string | SetQuestion | null> {
    // Still inside the Áp dụng tap (nothing awaited before here): arm audio and the screen lock.
    void unlockAudio();
    void requestWakeLock();
    const cur = latest.current;
    const item = cur.plan.exercises.find(
      (e) =>
        viewOf(cur, e).exerciseId === s.exerciseId &&
        e.sets.some((_, i) => !logOf(cur, e.itemKey, i)),
    );
    if (!item) return t("Bài này đã ghi đủ hiệp.");
    const { kind, seconds } = viewOf(cur, item);
    if (kind === "external" && s.loadKg === null) return t("Bài này cần số ký của tạ.");
    if (kind === "external" && !seconds && s.rir === null)
      return t("Chọn số lần còn làm thêm được.");
    const index = item.sets.findIndex((_, i) => !logOf(cur, item.itemKey, i));
    const ref = refKgOf(viewOf(cur, item), index, cur.logs);
    if (
      !confirmed &&
      kind === "external" &&
      s.loadKg !== null &&
      ref !== null &&
      isFarOff(s.loadKg, ref)
    )
      return {
        text: t("Bạn nhập {kg} kg, khác xa mức {ref} kg. Lưu đúng số này?", {
          kg: kgText(s.loadKg),
          ref: kgText(ref),
        }),
        yes: t("Lưu {kg} kg", { kg: kgText(s.loadKg) }),
      };
    const saved = await logSet(
      { itemKey: item.itemKey, index },
      { kg: s.loadKg, reps: s.reps, rir: s.rir },
      null,
    );
    return saved ? null : t("Không lưu được hiệp. Thử lại.");
  }

  /** What Hỏi Forge reads of the session: per exercise, the sets done and the next one. */
  const chatSession = (): AssistantSession => ({
    exercises: a.plan.exercises.map((item) => {
      const view = viewOf(a, item);
      const next = item.sets.findIndex((_, i) => !logOf(a, item.itemKey, i));
      return {
        exerciseId: view.exerciseId,
        nameVi: view.ex?.nameVi ?? view.exerciseId,
        done: item.sets.filter((_, i) => logOf(a, item.itemKey, i)).length,
        sets: item.sets.length,
        next:
          next === -1
            ? null
            : {
                loadKg:
                  view.kind === "external"
                    ? (a.nextLoads[setKey(item.itemKey, next)]?.loadKg ?? view.setAt(next).loadKg)
                    : null,
                reps: view.setAt(next).targetReps,
              },
      };
    }),
  });
  const chat = live && <AssistantButton session={{ summary: chatSession, onSet: chatSet }} />;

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
          rir: view.kind === "plyo" || view.seconds ? null : f.rir,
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
      t("Không lưu được thay đổi. Thử lại."),
    );
    setBusy(false);
    if (saved) afterSave();
  }

  /** The editor's button ("Xong hiệp", "Lưu thay đổi"): a far-off load is asked about first. */
  function onSave() {
    if (farOff && kg !== null && refKg !== null) setAskKg({ kg, ref: refKg });
    else void (openLog ? onEdit() : onDone());
  }

  async function onDelete() {
    if (!openLog || !openView) return;
    const removed = openLog;
    const name = exName(openView.ex, openView.exerciseId);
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
      t("Không xoá được hiệp. Thử lại."),
    );
    if (!saved) return;
    afterSave();
    const { itemKey: _, ...sent } = removed;
    setNote({
      text: t("Đã xoá hiệp {n} – {name}.", { n: removed.setIndex + 1, name }),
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

  /**
   * After a save, edit or delete: live moves on to the next set of the same exercise, review closes
   * the editor; the editor's button is scrolled into view above the fixed bar.
   */
  function afterSave() {
    setPicked(live ? undefined : null);
    setTimeout(
      () => document.querySelector("[data-editor]")?.scrollIntoView?.({ block: "nearest" }),
      60,
    );
  }

  function toggleTick(itemKey: string) {
    void update((cur) => {
      const item = cur.plan.exercises.find((e) => e.itemKey === itemKey);
      if (!item) return null;
      return { ...cur, ticks: { ...cur.ticks, [itemKey]: !itemDone(cur, item) } };
    }, keep);
  }

  async function onSwap(exerciseId: string) {
    if (!viewView) return;
    const target = open ?? firstOfItem;
    const { itemKey, exerciseId: plannedId } = viewView.item;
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
          ...settlePain(cur, viewOf(cur, viewView.item)),
          // The old exercise's adjusted loads must not carry over to the new one.
          nextLoads: Object.fromEntries(
            Object.entries(cur.nextLoads).filter(([k]) => !k.startsWith(`${itemKey}:`)),
          ),
        };
      },
      (next) => (report ? queued(report)(next) : keep(next)),
    );
  }

  /**
   * New pain and nothing to swap to: the exercise is dropped (ticked done, its open sets stay
   * unlogged) and the pain is logged on it now. Back to the overview.
   */
  async function onSkip() {
    if (!viewView) return;
    const target = open ?? firstOfItem;
    const { itemKey } = viewView.item;
    setSheet(null);
    let report: SyncOp | null = null;
    const saved = await update(
      (cur) => {
        report = painReport(cur, target);
        return {
          ...cur,
          ticks: { ...cur.ticks, [itemKey]: true },
          ...settlePain(cur, viewOf(cur, viewView.item)),
        };
      },
      (next) => (report ? queued(report)(next) : keep(next)),
    );
    if (saved) onBai(undefined);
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
    setForm({ ...f, kg: kgText(to) });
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
            reason: painReason(cur),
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
        {
          ...cur,
          status,
          finishedAt,
          pendingPain: null,
          pendingPainKind: null,
          pendingPainSite: null,
          restStartedAt: null,
        },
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
    // As the server ends it: one left open overnight stops with its last set, not at this tap.
    const at = finishOf(latest.current, new Date()).end.toISOString();
    return endSession(
      { op: "session.abandon", id: a.sessionId, at, reason: "emergency" },
      "abandoned",
      at,
    );
  };

  const onFinish = (answers: FinishAnswers) => {
    const finishedAt = finishOf(latest.current, new Date()).end.toISOString();
    return endSession(
      { op: "session.finish", id: a.sessionId, finishedAt, ...answers },
      "done",
      finishedAt,
    );
  };

  /** "Huỷ buổi" a session started by mistake: back to Hôm nay, to start afresh. */
  async function onCancel() {
    await queue.current.catch(() => {});
    try {
      await cancelSession(queryClient, a);
    } catch {
      setError(t("Không huỷ được buổi tập. Thử lại."));
      return;
    }
    await navigate({ to: "/" });
  }

  const lastLog = a.logs.at(-1);
  const restSec = a.plan.exercises.find((e) => e.itemKey === lastLog?.itemKey)?.restSec;
  const swapOptions = viewView ? swapChoices(a, viewView) : [];
  const reduceNote = canReduce
    ? null
    : openView?.kind !== "external"
      ? t("Bài này không có tạ để giảm, bấm Đổi bài nhé.")
      : reduceFrom === null
        ? t("Chưa có mức tạ để giảm. Nhập số ký hoặc bấm Đổi bài.")
        : t("Đã ở mức tạ nhẹ nhất, bấm Đổi bài nhé.");
  const left = unloggedCount(a);
  const sum = totals(a);
  const shownRecords = records ?? a.newRecords ?? [];
  const now = useNow(live);
  // Left open: nothing done on it for as long as the late-finish clip waits. Its clock stops
  // where the work did (never "360 phút"), and with a set logged the player asks: end it there
  // ("Kết thúc và lưu") or go on ("Tập tiếp", the stop then counts as a pause).
  const workedAt = activeAt(a);
  const idle = live && isIdle(a, now);
  const lastSet = lastSetAt(a);
  // Minutes of the session: so far while it runs, start to finish once it ended.
  const minutes = sessionMinutes(
    { startedAt: new Date(a.startedAt), pausedMs: a.pausedMs },
    new Date(a.finishedAt ?? (idle ? workedAt : now)),
  );

  function onKeepGoing() {
    const at = Date.now();
    let op: SyncOp | undefined;
    void update(
      (cur) => {
        if (!isIdle(cur, at)) return null; // answered already (a double tap)
        const pausedMs = (cur.pausedMs ?? 0) + (at - activeAt(cur));
        op = {
          op: "session.resume",
          id: cur.sessionId,
          at: new Date(at).toISOString(),
          pausedMs,
        };
        return { ...cur, pausedMs, resumedAt: at };
      },
      (next) => (op ? queued(op)(next) : Promise.resolve()),
    );
  }
  const cancellable = live && canCancel(a);
  // A stray "Bắt đầu" is noticed at once: for its first minutes the bar's button undoes it. Later
  // an untouched session may be one trained without logging, so the bar ends it as usual (the end
  // menu and Hôm nay still offer "Huỷ buổi").
  const strayStart = cancellable && now - Date.parse(a.startedAt) < STRAY_START_MS;
  // Such a session resumed on a later day (opened at home by mistake) is offered to cancel; one
  // still going past midnight is not, for its first 6 hours.
  const stale =
    cancellable &&
    localDate(new Date(a.startedAt)) < localDate(new Date(now)) &&
    now - Date.parse(a.startedAt) >= 6 * 3_600_000;

  const sheets = (
    <>
      {sheet === "swap" && (
        <SwapSheet
          options={swapOptions}
          plannedId={viewView?.item.exerciseId}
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
          kind={a.pendingPainKind ?? null}
          onKind={(kind) => void update((cur) => ({ ...cur, pendingPainKind: kind }), keep)}
          site={a.pendingPainSite ?? null}
          onSite={(site) => void update((cur) => ({ ...cur, pendingPainSite: site }), keep)}
          canReduce={canReduce}
          reduceNote={reduceNote}
          onPick={(level) => void update((cur) => ({ ...cur, pendingPain: level }), keep)}
          canSwap={swapOptions.length > 0}
          onSwap={() => setSheet("swap")}
          onSkip={onSkip}
          onReduce={onReduce}
          onLearn={() => setLearnPain(true)}
          onClose={() => setSheet(null)}
        />
      )}
      {/* A sibling of the pain sheet, not inside it, so it sits against the viewport, above it. */}
      {sheet === "pain" && learnPain && (
        <WhySheet reasons={[]} topics={[PAIN_TOPIC]} onClose={() => setLearnPain(false)} />
      )}
      {confirmEnd && (
        // Asked before the finish questions, so a stray tap never ends the session.
        <Actions
          opened
          onBackdropClick={() => setConfirmEnd(false)}
          role="dialog"
          aria-modal="true"
          aria-label={t("Kết thúc buổi tập")}
        >
          <ActionsGroup>
            <ActionsButton
              bold
              onClick={() => {
                setConfirmEnd(false);
                setSheet("finish");
              }}
            >
              {t("Kết thúc và lưu")}
            </ActionsButton>
            {cancellable && (
              <ActionsButton
                colors={{ textIos: "text-destructive" }}
                onClick={() => {
                  setConfirmEnd(false);
                  void onCancel();
                }}
              >
                {t("Huỷ buổi")}
              </ActionsButton>
            )}
          </ActionsGroup>
          <ActionsGroup>
            <ActionsButton onClick={() => setConfirmEnd(false)}>{t("Tập tiếp")}</ActionsButton>
          </ActionsGroup>
        </Actions>
      )}
      {idle && lastSet !== null && sheet === null && !confirmEnd && (
        // No way past it but an answer: a session left open is settled before anything else.
        <Actions opened role="dialog" aria-modal="true" aria-label={t("Buổi tập còn dở")}>
          <ActionsGroup>
            <ActionsLabel>
              {t(
                "Buổi này mở từ {time} ngày {day}, hiệp cuối ghi lúc {last}. Lưu thì buổi tính đến hiệp cuối: {min} phút.",
                {
                  time: HH_MM.format(Date.parse(a.startedAt)),
                  day: dayShort(localDate(new Date(a.startedAt))),
                  last: HH_MM.format(lastSet),
                  min: finishOf(a, new Date(now)).minutes,
                },
              )}
            </ActionsLabel>
            <ActionsButton bold onClick={() => setSheet("finish")}>
              {t("Kết thúc và lưu")}
            </ActionsButton>
          </ActionsGroup>
          <ActionsGroup>
            <ActionsButton onClick={onKeepGoing}>{t("Tập tiếp")}</ActionsButton>
          </ActionsGroup>
        </Actions>
      )}
      {askKg && (
        <Actions
          opened
          onBackdropClick={() => setAskKg(null)}
          role="dialog"
          aria-modal="true"
          aria-label={t("Kiểm tra số ký")}
        >
          <ActionsGroup>
            <ActionsLabel>
              {t("Bạn nhập {kg} kg, khác xa mức {ref} kg. Lưu đúng số này?", {
                kg: kgText(askKg.kg),
                ref: kgText(askKg.ref),
              })}
            </ActionsLabel>
            <ActionsButton
              onClick={() => {
                setAskKg(null);
                void (openLog ? onEdit() : onDone());
              }}
            >
              {t("Lưu {kg} kg", { kg: kgText(askKg.kg) })}
            </ActionsButton>
          </ActionsGroup>
          <ActionsGroup>
            <ActionsButton
              bold
              onClick={() => {
                setAskKg(null);
                // Back in the editor's kg field (SetRow's id), to type it again.
                if (open) document.getElementById(`kg-${open.index}`)?.focus();
              }}
            >
              {t("Sửa lại")}
            </ActionsButton>
          </ActionsGroup>
        </Actions>
      )}
    </>
  );

  const go = (itemKey: string | undefined, replace = false) => {
    setPicked(undefined);
    onBai(itemKey, replace);
  };
  // After this exercise's last set: the next one still to do, in plan order from here and then
  // from the top, so one tap moves on. With none left the same place ends the session.
  const at = viewItem ? a.plan.exercises.indexOf(viewItem) : -1;
  const upNext =
    live && viewItem && firstOfItem === null
      ? [...a.plan.exercises.slice(at + 1), ...a.plan.exercises.slice(0, at)].find(
          (e) => !itemDone(a, e),
        )
      : undefined;
  const moveOn =
    live && viewItem && firstOfItem === null
      ? upNext
        ? {
            label: t("Bài tiếp: {name}", {
              name: exName(viewOf(a, upNext).ex, viewOf(a, upNext).exerciseId),
            }),
            // In place of this page: "Quay lại" on the next exercise leads to the list.
            onClick: () => go(upNext.itemKey, true),
          }
        : { label: t("Kết thúc buổi tập"), onClick: () => setSheet("finish") }
      : undefined;
  const feedback = (
    <Block className="space-y-3">
      {error && (
        <p role="alert" className="text-center">
          {error}
        </p>
      )}
      {live && left === 0 && <p className="text-center">{t("Xong hết các hiệp rồi.")}</p>}
    </Block>
  );
  // Room for the fixed bar, so nothing on the page ends up under it.
  const spacer = live && <div aria-hidden style={{ height: BAR_SPACE }} />;

  return (
    <>
      {viewItem && viewView ? (
        <Page key={viewItem.itemKey}>
          <Navbar
            transparent
            // In the row, not centred over it: a long name cuts off before the buttons on the
            // right instead of running under them.
            centerTitle={false}
            titleClassName="min-w-0 flex-1 pe-2"
            title={
              <span aria-hidden="true" className="block truncate">
                {exName(viewView.ex, viewView.exerciseId)}
              </span>
            }
            left={<BackLink fallback={() => onBai(undefined, true)} />}
            right={
              live && (
                <GlassGroup>
                  {chat}
                  <GlassButton aria-label={t("Đổi bài")} onClick={() => setSheet("swap")}>
                    <SwapIcon />
                  </GlassButton>
                  <GlassButton aria-label={t("Báo đau")} onClick={() => setSheet("pain")}>
                    <BandaidsIcon />
                  </GlassButton>
                </GlassGroup>
              )
            }
            colors={{ bgIos: "bg-bg" }}
          />
          <ExercisePage
            a={a}
            item={viewItem}
            view={viewView}
            open={open}
            editable={editable}
            setsEditable={setsEditable}
            f={f}
            canSave={canSave}
            onForm={onForm}
            onSave={onSave}
            onDelete={onDelete}
            moveOn={moveOn}
            onPick={(ref) => {
              setPicked(ref);
              if (ref)
                setTimeout(
                  () =>
                    document.querySelector("[data-editor]")?.scrollIntoView?.({ block: "nearest" }),
                  60,
                );
            }}
            onWhy={setWhy}
          />
          {feedback}
          {spacer}
          {sheets}
        </Page>
      ) : (
        <Page key="overview">
          {/* Transparent, as TabPage's bar: its inline title fades in under the scroll edge. */}
          <Navbar
            transparent
            title={<span aria-hidden="true">{t(a.plan.nameVi)}</span>}
            left={<BackLink />}
            right={
              live && (
                <div className="flex items-center gap-2">
                  {chat}
                  {/* A word, not a glyph, on purpose: ending is the bar's main action. It always
                      asks first, so a stray tap never ends the session. Before anything is logged
                      there is nothing to end: the same place undoes a stray "Bắt đầu" (nothing
                      is lost, the plan stays the next session). */}
                  {strayStart ? (
                    <button
                      type="button"
                      className="glass press-sink flex h-11 items-center rounded-full px-4 t-head text-destructive"
                      onClick={() => void onCancel()}
                    >
                      {t("Huỷ buổi")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={t("Kết thúc buổi")}
                      className="glass press-sink flex h-11 items-center rounded-full px-4 t-head text-ink"
                      onClick={() => setConfirmEnd(true)}
                    >
                      {t("Kết thúc")}
                    </button>
                  )}
                </div>
              )
            }
            colors={{ bgIos: "bg-bg" }}
          />
          <SessionHero plan={a.plan} />
          <div className="px-[calc(var(--margin)+4px)] pt-3 t-sub text-text-2">
            <h1 className="t-large text-text">{t(a.plan.nameVi)}</h1>
            <p className="mt-1">
              {idle && lastSet === null
                ? // Open for hours with nothing logged: there are no minutes to speak of.
                  t("{done}/{total} bài xong", {
                    done: doneCount(a),
                    total: a.plan.exercises.length,
                  })
                : t("{done}/{total} bài xong · {min} phút", {
                    done: doneCount(a),
                    total: a.plan.exercises.length,
                    min: minutes,
                  })}
            </p>
            {a.finishedAt && (
              <p>
                {t(a.status === "abandoned" ? "Đã dừng lúc {time}" : "Đã kết thúc lúc {time}", {
                  time: HH_MM.format(Date.parse(a.finishedAt)),
                })}
              </p>
            )}
            {!live && (
              <p>
                {t("{n} hiệp · đã nâng tổng {kg} kg", {
                  n: sum.sets,
                  kg: numberVi(Math.round(sum.volumeKg)),
                })}
              </p>
            )}
            {!live && !setsEditable && <p>{t("Buổi đã qua ngày, chỉ xem được.")}</p>}
            {!live && !editable && setsEditable && (
              <p>{t("Buổi đã qua ngày. Bạn vẫn sửa hoặc xoá được hiệp đã ghi trong 7 ngày.")}</p>
            )}
          </div>
          {stale && (
            <Block className="space-y-3">
              <p>
                {t(
                  "Buổi này mở từ hôm trước và chưa ghi hiệp nào. Huỷ nó rồi bắt đầu buổi mới ở Hôm nay.",
                )}
              </p>
              <Button rounded large tonal onClick={() => void onCancel()}>
                {t("Huỷ buổi")}
              </Button>
            </Block>
          )}
          {!live && shownRecords.length > 0 && (
            <section className="px-[calc(var(--margin)+16px)] pt-4">
              <h2 className="t-head">{t("Kỷ lục buổi này")}</h2>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {shownRecords.map((r) => (
                  <li key={r.exerciseId}>{recordLine(r)}</li>
                ))}
              </ul>
            </section>
          )}
          <Section
            id="bai-tap-title"
            title={t("Bài tập")}
            footer={t("Bấm vào một bài để xem cách làm và ghi hiệp.")}
          >
            <ul className="mx-[var(--margin)] space-y-3">
              {a.plan.exercises.map((item) => (
                <ExerciseRow
                  key={item.itemKey}
                  a={a}
                  item={item}
                  editable={editable}
                  avoid={painAvoid(a, null)}
                  onOpen={() => go(item.itemKey)}
                  onTick={() => toggleTick(item.itemKey)}
                />
              ))}
            </ul>
          </Section>
          {feedback}
          {onReopen && (
            <Block className="space-y-3">
              <ReopenButton onReopen={onReopen} />
            </Block>
          )}
          {spacer}
          {sheets}
        </Page>
      )}
      {live && (
        // Always in reach on a phone, on every level and wherever the page is scrolled: the rest
        // countdown and the emergency stop. Below the sheets (z-40), so an open sheet covers it.
        <div className="glass fixed inset-x-[var(--margin)] bottom-[max(8px,env(safe-area-inset-bottom))] z-30 flex h-14 items-center gap-2 rounded-full pl-5 pr-2">
          <div className="min-w-0 flex-1">
            {/* With every set logged there is nothing left to rest for. */}
            {a.restStartedAt !== null && restSec !== undefined && left > 0 && (
              <RestTimer
                key={a.restStartedAt}
                sessionId={a.sessionId}
                startedAt={a.restStartedAt}
                restSec={restSec}
                onSkip={() => void update((cur) => ({ ...cur, restStartedAt: null }), keep)}
              />
            )}
          </div>
          <EmergencyStop onStop={onEmergencyStop} />
        </div>
      )}
      {live && <RecordCelebration text={celebration} onClose={hideCelebration} />}
      <UndoToast note={note} onDone={() => setNote(null)} />
    </>
  );
}

/**
 * The current time, repainted every 30 s while `on`, and at once when the app comes back to the
 * front (a suspended page's interval may be minutes late; the left-open question must not be).
 */
function useNow(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [on]);
  return now;
}

/** "3 hiệp · 8–10 lần · 60 kg": what the exercise asks, from the plan and the loads adjusted so far. */
function plannedLine(a: ActiveSession, view: ItemView): string {
  const { item } = view;
  const [lo, hi] = view.setAt(0).targetReps;
  const parts = [
    t("{n} hiệp", { n: item.sets.length }),
    view.seconds
      ? lo === hi
        ? t("{n} giây", { n: lo })
        : t("{lo}–{hi} giây", { lo, hi })
      : lo === hi
        ? t("{n} lần", { n: lo })
        : t("{lo}–{hi} lần", { lo, hi }),
  ];
  const kg = a.nextLoads[setKey(item.itemKey, 0)]?.loadKg ?? view.setAt(0).loadKg;
  if (view.kind === "external" && kg !== null) parts.push(`${kgText(kg)} kg`);
  return parts.join(" · ");
}

/** One exercise of the overview: tick ring, photo, name and what it asks, a chevron into its page. */
function ExerciseRow({
  a,
  item,
  editable,
  avoid,
  onOpen,
  onTick,
}: {
  a: ActiveSession;
  item: ActiveSession["plan"]["exercises"][number];
  editable: boolean;
  /** Joints and muscles with new pain this session; a not-done exercise loading them is marked. */
  avoid: PainAvoid;
  onOpen: () => void;
  onTick: () => void;
}) {
  const view = viewOf(a, item);
  const name = exName(view.ex, view.exerciseId);
  const done = itemDone(a, item);
  const logged = item.sets.filter((_, i) => logOf(a, item.itemKey, i)).length;
  // The tick sits on the photo's corner, as Fitness+ sets its badges: a disc that reads on any photo.
  const ring = done ? (
    <span className="flex size-7 items-center justify-center rounded-full bg-white">
      <CheckCircleFillIcon className="size-7 text-training" />
    </span>
  ) : (
    <span className="flex size-7 items-center justify-center rounded-full bg-black/45">
      <CircleIcon className="size-[22px] text-white" />
    </span>
  );
  return (
    <li className="relative">
      <button
        type="button"
        aria-label={t("Mở bài {name}", { name })}
        onClick={onOpen}
        className="press-dim flex w-full items-center gap-3 text-left"
      >
        <span className="relative w-[44%] shrink-0">
          <ExerciseCover exerciseId={view.exerciseId} className="block w-full rounded-2xl" />
          {!done && logged > 0 && (
            <span className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2 py-0.5 t-foot font-semibold text-white num">
              {t("{done}/{total} hiệp", { done: logged, total: item.sets.length })}
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block t-head">{name}</span>
          <span className="mt-0.5 block t-sub text-text-2 num">{plannedLine(a, view)}</span>
          {itemSkipped(a, item) && (
            <span className="mt-0.5 block t-sub text-text-2">{t("Bỏ qua, chưa ghi hiệp nào")}</span>
          )}
          {!done && loadsAny(view.ex, avoid) && (
            <span className="mt-0.5 block t-sub text-text-2">
              {t("Đụng chỗ đang đau, nên bỏ qua")}
            </span>
          )}
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
      </button>
      {editable ? (
        <button
          type="button"
          aria-pressed={done}
          aria-label={t("Xong bài – {name}", { name })}
          onClick={onTick}
          className="press-sink absolute top-0 left-0 flex size-11 items-center justify-center"
        >
          {ring}
        </button>
      ) : (
        <span className="absolute top-0 left-0 flex size-11 items-center justify-center">
          {ring}
        </span>
      )}
    </li>
  );
}

/**
 * The session's picture at the top of its page, as Fitness+ opens a workout: the first main lift's
 * photo (else the first exercise with one) wide across the page.
 */
function SessionHero({ plan }: { plan: ActiveSession["plan"] }) {
  const withPhoto = plan.exercises.filter((e) => imagesFor(e.exerciseId).length > 0);
  const lead = withPhoto.find((e) => e.role === "main") ?? withPhoto[0];
  if (!lead) return null;
  return (
    <ExerciseCover
      exerciseId={lead.exerciseId}
      aspect="aspect-[16/9]"
      className="mx-[var(--margin)] mt-1 block w-[calc(100%-2*var(--margin))] rounded-3xl"
    />
  );
}

/**
 * One exercise's page: the photo loop, the video, how to do it, the sets (any of them opens its
 * editor) and the rest of the guide. The only prominent button is the open editor's save.
 */
function ExercisePage({
  a,
  item,
  view,
  open,
  editable,
  setsEditable,
  f,
  canSave,
  onForm,
  onSave,
  onDelete,
  moveOn,
  onPick,
  onWhy,
}: {
  a: ActiveSession;
  item: ActiveSession["plan"]["exercises"][number];
  view: ItemView;
  open: SetRef | null;
  editable: boolean;
  setsEditable: boolean;
  f: SetForm;
  canSave: boolean;
  onForm: (next: SetForm) => void;
  onSave: () => void;
  onDelete: () => void;
  /** Live, once every set here is logged: the one tap onwards (the next exercise, or the end). */
  moveOn?: { label: string; onClick: () => void };
  onPick: (ref: SetRef | null) => void;
  onWhy: (reasons: Reason[]) => void;
}) {
  const name = exName(view.ex, view.exerciseId);
  const guide = guideFor(view.exerciseId);
  const key = open ? setKey(open.itemKey, open.index) : null;
  const section = (id: string, title: string, lines: string[], numbered = false) =>
    lines.length > 0 && (
      <Section id={id} title={t(title)} list>
        <TextRows lines={lines} numbered={numbered} />
      </Section>
    );
  // The sets come right under the photos, so the open set and its "Xong hiệp" fit a phone screen
  // without a scroll; the video and the how-to follow. On a short screen the editor is brought
  // above the fixed bar once (its scroll margin), never left under "Dừng khẩn cấp".
  useEffect(() => {
    document.querySelector("[data-editor]")?.scrollIntoView?.({ block: "nearest" });
  }, []);
  return (
    <>
      <header className="px-[calc(var(--margin)+4px)] pt-3">
        <h1 className="t-large">{name}</h1>
      </header>
      {imagesFor(view.exerciseId).length > 0 && (
        <div className="mx-[var(--margin)] mt-4 overflow-hidden rounded-3xl bg-card">
          <ExerciseImages
            exerciseId={view.exerciseId}
            size="loop"
            className="[&_figcaption]:px-4 [&_figcaption]:pb-2"
          />
        </div>
      )}
      <Section id="hiep-title" title={t("Hiệp")} list>
        <ul className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
          {item.sets.map((_, i) => {
            const k = setKey(item.itemKey, i);
            const log = logOf(a, item.itemKey, i);
            const planned = view.setAt(i);
            const next = a.nextLoads[k];
            const formOpen = k === key;
            // Logged before a swap, on the exercise this one replaced: named for what it was, and
            // read only here (this exercise's editor may have no kg field to keep its load).
            const other = log && log.exerciseId !== view.exerciseId ? log.exerciseId : null;
            return (
              <SetRow
                key={k}
                index={i}
                planned={planned}
                kind={view.kind}
                seconds={view.seconds}
                loadKg={next?.loadKg ?? planned.loadKg}
                adjustedFrom={next?.from ?? null}
                adjustReason={next?.reason}
                done={log}
                doneOn={
                  other
                    ? {
                        name: exName(exerciseById(other), other),
                        seconds: inSeconds(exerciseById(other)),
                      }
                    : undefined
                }
                onOpen={
                  !other && (log ? setsEditable : editable)
                    ? () => onPick(formOpen ? null : { itemKey: item.itemKey, index: i })
                    : undefined
                }
                form={
                  formOpen
                    ? {
                        value: f,
                        onChange: onForm,
                        onSave,
                        canSave,
                        ...(log && { onDelete }),
                      }
                    : undefined
                }
                onWhy={onWhy}
              />
            );
          })}
        </ul>
        {moveOn && (
          <div className="mx-[var(--margin)] mt-4">
            <Button large rounded onClick={moveOn.onClick}>
              {moveOn.label}
            </Button>
          </div>
        )}
      </Section>
      <div className="px-[calc(var(--margin)+16px)] pt-4">
        <ExerciseVideo exerciseId={view.exerciseId} />
      </div>
      {section("cach-lam-title", "Cách làm", view.ex?.cuesVi ?? [], true)}
      <LinkRow
        className="mt-6"
        aria-label={t("Cách Forge xếp bài {name}", { name })}
        onClick={() => onWhy(view.swappedFrom === null ? item.reasons : swapReasons(view))}
      >
        {t("Cách Forge xếp bài này")}
      </LinkRow>
      {guide && (
        <>
          {section("chuan-bi-title", "Chuẩn bị", guide.setupVi)}
          {section("loi-title", "Lỗi hay gặp", guide.mistakesVi)}
          {section("tho-title", "Thở", [guide.breathingVi])}
          {section("an-toan-title", "An toàn", [guide.safetyVi])}
        </>
      )}
      <p className="px-[calc(var(--margin)+16px)] pt-6 t-foot text-text-2">{t(GUIDE_FOOTER_VI)}</p>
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
        {t("Mở lại buổi")}
      </Button>
      {status === "error" && (
        <p role="alert" className="text-center">
          {t("Không mở lại được. Có thể bạn đang có buổi khác chưa kết thúc.")}
        </p>
      )}
    </>
  );
}
