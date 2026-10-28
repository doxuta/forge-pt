import { exerciseById } from "@forge/content";
import {
  adjustNextSetLoad,
  type Exercise,
  formatNumberVi as formatKg,
  type PlannedExercise,
  type PlannedSet,
  parseKg,
  type Reason,
  roundToIncrement,
  type SyncOp,
} from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, Button, Navbar, Page } from "konsta/react";
import { useEffect, useRef, useState } from "react";
import { EmergencyStop } from "../components/EmergencyStop.tsx";
import { type FinishAnswers, FinishSheet } from "../components/FinishSheet.tsx";
import { nextSessionQueryOptions } from "../components/NextSessionCard.tsx";
import { PainSheet } from "../components/PainSheet.tsx";
import { RestTimer } from "../components/RestTimer.tsx";
import { type LoadKind, type SetForm, SetRow } from "../components/SetRow.tsx";
import { SwapSheet } from "../components/SwapSheet.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { type ActiveSession, saveActiveSession, useActiveSession } from "../data/activeSession.ts";
import { enqueue } from "../data/outbox.ts";
import { closeAudio, installAudioRearm, unlockAudio } from "../lib/beep.ts";
import { requestWakeLock } from "../lib/wakeLock.ts";

export const Route = createFileRoute("/_app/tap/$sessionId")({ component: SessionScreen });

// A swapped-in exercise restarts at RIR 3 with calibration; plyo keeps the builder's 3–5 jumps.
const SWAP_TARGET_RIR = 3;
const PLYO_REPS: [number, number] = [3, 5];
const PAIN_LOAD_FACTOR = 0.9; // "Giảm 10%"

// Session screens currently mounted (0 or 1, briefly 2 under StrictMode).
let mountedScreens = 0;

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

function SessionScreen() {
  const { sessionId } = Route.useParams();
  const [active, setActive] = useActiveSession();

  // Keep the screen on and audio armed for as long as this route is open; failures are ignored.
  useEffect(() => {
    mountedScreens++;
    const release = requestWakeLock();
    const offRearm = installAudioRearm();
    return () => {
      mountedScreens--;
      offRearm();
      // Deferred: StrictMode remounts at once, and the live mount keeps the shared lock and audio.
      queueMicrotask(() => {
        if (mountedScreens > 0) return;
        void release.then(
          (r) => r(),
          () => {},
        );
        void closeAudio();
      });
    };
  }, []);

  if (active === undefined) return null;
  if (active?.sessionId !== sessionId) {
    return (
      <Page>
        <Navbar title={<h1>Không có buổi đang tập</h1>} />
        <Block>
          <Link to="/" className="block py-2 text-center text-accent underline">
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
  // RIR stays optional: a set logged without it just skips autoregulation.
  const canDone = !busy && reps !== null && (kind !== "external" || kg !== null);

  // Every change starts from the newest saved state, not this render's snapshot (a tap can
  // land before the previous save re-renders), and writes run one at a time in tap order.
  // The ref only moves after a write succeeds, so a failed write is never built upon.
  // Each link catches its own failure (change or write), so the queue never stays rejected.
  const latest = useRef(a);
  const queue = useRef<Promise<void>>(Promise.resolve());

  function update(
    change: (cur: ActiveSession) => ActiveSession | null,
    write: (next: ActiveSession) => Promise<void> = saveActiveSession,
    failText = "Không lưu được. Thử lại.",
  ): Promise<void> {
    queue.current = queue.current.then(async () => {
      try {
        const next = change(latest.current);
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
    setBusy(true);
    setError(null);
    await update(
      (cur) => {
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

        return {
          ...cur,
          logs: [...cur.logs, { ...log, itemKey }],
          nextLoads,
          pendingPain: null,
          restStartedAt: Date.now(),
        };
      },
      async (next) => {
        if (!log) return;
        await enqueue({ op: "set.log", ...log }, async (db) => {
          await db.activeSession.put(next, "current");
        });
      },
      "Không lưu được hiệp. Thử lại.",
    );
    setBusy(false);
  }

  async function onSwap(exerciseId: string) {
    if (!current) return;
    const { itemKey } = current.view.item;
    setSheet(null);
    await update((cur) => ({
      ...cur,
      swaps: { ...cur.swaps, [itemKey]: exerciseId },
      // The old exercise's adjusted loads must not carry over to the new one.
      nextLoads: Object.fromEntries(
        Object.entries(cur.nextLoads).filter(([k]) => !k.startsWith(`${itemKey}:`)),
      ),
    }));
  }

  const reduceFrom = kg ?? suggested;
  const reduceStep = current?.view.kind === "external" ? current.view.ex?.incrementKg : undefined;

  async function onReduce() {
    if (!key || reduceFrom === null || reduceStep === undefined) return;
    const to = roundToIncrement(reduceFrom * PAIN_LOAD_FACTOR, reduceStep, "down");
    setSheet(null);
    // Only ever lower the load: below one step it would round to 0, so keep what is there.
    if (to <= 0 || to >= reduceFrom) return;
    setForm({ ...f, kg: formatKg(to) });
    await update((cur) => ({
      ...cur,
      nextLoads: {
        ...cur.nextLoads,
        [key]: {
          loadKg: to,
          from: reduceFrom,
          manual: false,
          // Pain lowered it, not autoregulation: "Vì sao?" explains the pain light.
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
    await enqueue(op, async (db) => {
      await db.activeSession.delete("current");
      await db.cachedPlan.delete("next");
    });
    // Reset, not invalidate: offline the refetch fails and would keep showing this session.
    await queryClient.resetQueries({ queryKey: nextSessionQueryOptions.queryKey });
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
  const swapOptions = current
    ? current.view.item.substitutes
        .filter((id) => id !== current.view.exerciseId)
        .map((id) => exerciseById(id))
        .filter((ex) => ex !== undefined)
    : [];

  return (
    <Page>
      <Navbar title={<h1>{a.plan.nameVi}</h1>} />
      {a.restStartedAt !== null && restSec !== undefined && (
        <RestTimer
          key={a.restStartedAt}
          startedAt={a.restStartedAt}
          restSec={restSec}
          onSkip={() => void update((cur) => ({ ...cur, restStartedAt: null }))}
        />
      )}
      {a.plan.exercises.map((item) => {
        const view = viewOf(a, item);
        const isCurrent = current?.view.item.itemKey === item.itemKey;
        return (
          <section key={item.itemKey} className="my-6">
            <div className="flex items-baseline justify-between gap-4 px-4">
              <h2 className="text-lg font-semibold">{view.ex?.nameVi ?? view.exerciseId}</h2>
              <button
                type="button"
                className="shrink-0 text-accent underline"
                onClick={() => setWhy(item.reasons)}
              >
                Vì sao?
              </button>
            </div>
            {isCurrent && (
              <div className="mt-2 flex gap-2 px-4">
                <Button small outline onClick={() => setSheet("swap")}>
                  Đổi bài
                </Button>
                <Button small outline onClick={() => setSheet("pain")}>
                  Báo đau
                </Button>
              </div>
            )}
            <ul className="mx-4 mt-2 rounded-lg bg-white">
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
        <Button large onClick={() => setSheet("finish")}>
          Kết thúc buổi
        </Button>
        <EmergencyStop onStop={onEmergencyStop} />
      </Block>
      {sheet === "swap" && (
        <SwapSheet options={swapOptions} onPick={onSwap} onClose={() => setSheet(null)} />
      )}
      {sheet === "finish" && <FinishSheet onSave={onFinish} onClose={() => setSheet(null)} />}
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
      {sheet === "pain" && (
        <PainSheet
          value={a.pendingPain}
          canReduce={reduceFrom !== null && reduceStep !== undefined}
          onPick={(level) => void update((cur) => ({ ...cur, pendingPain: level }))}
          onSwap={() => setSheet("swap")}
          onReduce={onReduce}
          onClose={() => setSheet(null)}
        />
      )}
    </Page>
  );
}
