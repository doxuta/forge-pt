import type { PlannedSession, SessionDetail } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { finishOf, fromDetail, totals, viewOf } from "../src/lib/sessionView.ts";

const at = (hhmm: string, day = "2026-11-02") => `${day}T${hhmm}:00.000+07:00`;
const BENCH = "barbell-bench-press";
const INCLINE = "incline-barbell-bench-press";

const plan: PlannedSession = {
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises: [
    {
      itemKey: "upper_a:0",
      exerciseId: BENCH,
      role: "main",
      sets: [0, 1, 2].map(() => ({ targetReps: [6, 10], targetRir: 2, loadKg: 62.5 })),
      restSec: 120,
      substitutes: [INCLINE],
      reasons: [],
    },
  ],
  estimatedMinutes: 55,
  deload: false,
  reasons: [],
};

const log = (i: number, exerciseId: string, swappedFrom: string | null, loadKg: number) => ({
  id: crypto.randomUUID(),
  sessionId: "s",
  exerciseId,
  setIndex: i,
  loadKg,
  reps: 8,
  rir: 2,
  pain: null,
  isWarmup: false,
  completedAt: new Date(Date.parse(at("18:00")) + (i + 1) * 120_000).toISOString(),
  swappedFrom,
});

const detail = (logs: SessionDetail["logs"]): SessionDetail => ({
  id: "s",
  slotKey: "upper_a",
  templateKey: "ul4",
  status: "done",
  startedAt: new Date(at("18:00")).toISOString(),
  finishedAt: new Date(at("19:00")).toISOString(),
  plan,
  logs,
  records: [],
  editable: true,
  setsEditable: true,
});

describe("fromDetail", () => {
  it("drops a swap the lifter undid later in the session, as the server does", () => {
    const back = fromDetail(
      detail([log(0, INCLINE, BENCH, 25), log(1, INCLINE, BENCH, 25), log(2, BENCH, null, 62.5)]),
    );
    expect(back.swaps).toEqual({});
    const held = fromDetail(detail([log(0, BENCH, null, 62.5), log(1, INCLINE, BENCH, 25)]));
    expect(held.swaps).toEqual({ "upper_a:0": INCLINE });
  });

  it("keeps the time a reopened session sat finished", () => {
    expect(fromDetail({ ...detail([]), pausedMs: 3_600_000 }).pausedMs).toBe(3_600_000);
  });
});

describe("finishOf", () => {
  it("ends a session left open overnight with its last set, as the server does", () => {
    const a = fromDetail({ ...detail([log(0, BENCH, null, 62.5)]), status: "in_progress" });
    const { end, minutes } = finishOf(a, new Date(at("09:00", "2026-11-03")));
    expect(end.toISOString()).toBe(new Date(at("18:07")).toISOString());
    expect(minutes).toBe(7);
  });
});

describe("seconds (spec §4.7)", () => {
  const CARRY = "farmer-carry";
  const withCarry = (logs: SessionDetail["logs"]) =>
    fromDetail({
      ...detail(logs),
      plan: {
        ...plan,
        exercises: [
          ...plan.exercises,
          {
            ...plan.exercises[0],
            itemKey: "upper_a:1",
            exerciseId: CARRY,
            role: "accessory",
            sets: [0, 1].map(() => ({ targetReps: [30, 60], targetRir: null, loadKg: 20 })),
            substitutes: ["front-plank"],
          },
        ],
      },
    });

  it("leaves a carry's kg × seconds out of the kg moved", () => {
    const a = withCarry([
      { ...log(0, BENCH, null, 60), reps: 8 },
      { ...log(0, CARRY, null, 20), reps: 60 },
    ]);
    expect(totals(a)).toEqual({ sets: 2, volumeKg: 480 });
  });

  it("reads a carry, and a hold swapped in, as seconds with no RIR to aim for", () => {
    const a = withCarry([]);
    const carry = viewOf(a, a.plan.exercises[1] as PlannedSession["exercises"][number]);
    expect(carry).toMatchObject({ kind: "external", seconds: true });
    a.swaps["upper_a:1"] = "front-plank";
    const plank = viewOf(a, a.plan.exercises[1] as PlannedSession["exercises"][number]);
    expect(plank).toMatchObject({ kind: "bodyweight", seconds: true });
    expect(plank.setAt(0)).toEqual({ targetReps: [20, 60], targetRir: null, loadKg: null });
    expect(viewOf(a, a.plan.exercises[0] as PlannedSession["exercises"][number]).seconds).toBe(
      false,
    );
  });
});
