import { Block, Segmented, SegmentedButton } from "konsta/react";
import { useState } from "react";
import { useActiveSession } from "../data/activeSession.ts";
import type { ActiveSession, SessionRecord } from "../data/db.ts";
import { savedStats } from "../data/stats.ts";
import { useCountUp } from "../lib/countUp.ts";
import { t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { doneCount, totals } from "../lib/sessionView.ts";
import { CheckIcon, DumbbellFillIcon } from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { Choice } from "./onboarding/Choice.tsx";
import { recordLine } from "./RecordCelebration.tsx";
import { GlassButton, Section } from "./ui.tsx";

export type FinishAnswers = {
  srpe: number;
  feeling: "light" | "ok" | "hard" | null;
  jointPain: boolean | null;
};

/** A 1–10 (or 0–10) scale as one segmented control, named by its legend. */
export function ScalePicker({
  legend,
  from = 1,
  to = 10,
  value,
  onPick,
}: {
  legend: string;
  from?: number;
  to?: number;
  value: number | null;
  onPick: (n: number) => void;
}) {
  const steps = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return (
    <fieldset className="px-[var(--margin)]">
      <legend className="px-4 pt-8 pb-2 t-head text-text-2">{legend}</legend>
      <Segmented strong>
        {steps.map((n) => (
          <SegmentedButton
            key={n}
            type="button"
            className="min-h-11"
            active={value === n}
            aria-pressed={value === n}
            onClick={() => onPick(n)}
          >
            {String(n)}
          </SegmentedButton>
        ))}
      </Segmented>
    </fieldset>
  );
}

/** A required 1–10 effort score (session RPE), named by its legend. */
export const EffortPicker = (p: {
  legend: string;
  value: number | null;
  onPick: (n: number) => void;
}) => <ScalePicker {...p} />;

/**
 * Sessions saved through this sheet on this device, newest last. One found here again was reopened,
 * and Hôm nay's copy of the week may count it already.
 */
const FINISHED = "finished";
const finishedIds = () => readCopy<string[]>(FINISHED) ?? [];

/** A trophy, a new record's mark (icons.tsx has none). Decorative. */
const TrophyIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    className={className}
  >
    <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
    <path d="M7 5.5H5a1 1 0 0 0-1 1V7a3.5 3.5 0 0 0 3.6 3.5" />
    <path d="M17 5.5h2a1 1 0 0 1 1 1V7a3.5 3.5 0 0 1-3.6 3.5" />
    <path d="M12 14v4" />
    <rect x="8.5" y="18" width="7" height="2.75" rx="1" />
  </svg>
);

/**
 * One figure of the summary in training blue, counting up once as the sheet opens. VoiceOver
 * reads the final figure only (`spoken`, "45 phút"), never one on its way up.
 */
function Figure({
  label,
  value,
  unit,
  spoken,
}: {
  label: string;
  value: number;
  unit: string;
  spoken: string;
}) {
  const n = useCountUp(value);
  return (
    <div className="min-w-0">
      <dt className="t-sub text-text">{label}</dt>
      <dd className="text-training-text">
        <span className="sr-only">{spoken}</span>
        <span aria-hidden="true">
          <span className="t-metric-xl">{numberVi(n)}</span>
          <span className="ml-1 t-title3 font-bold">{unit}</span>
        </span>
      </dd>
    </div>
  );
}

/** This week's sessions with this one, as a ring that sweeps in once (styles.css .ring-fill). */
function WeekFigure({ done, goal }: { done: number; goal: number }) {
  // The share drawn, to a tenth of a percent; the dash leaves the rest of the circle.
  const pct = Math.round(Math.min(done / goal, 1) * 1000) / 10;
  return (
    <div className="min-w-0">
      <dt className="t-sub text-text">{t("Tuần này")}</dt>
      <dd className="flex items-center gap-2 text-training-text">
        <span className="sr-only">{t("{done} trên {n} buổi", { done, n: goal })}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 32 32"
          className="size-8 shrink-0 -rotate-90 text-training"
        >
          <circle
            cx={16}
            cy={16}
            r={12.5}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.2}
            strokeWidth={5}
          />
          <circle
            data-fill
            className="ring-fill"
            cx={16}
            cy={16}
            r={12.5}
            fill="none"
            stroke="currentColor"
            strokeWidth={5}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            style={{ strokeDashoffset: String(Math.round((100 - pct) * 10) / 10) }}
          />
        </svg>
        <span aria-hidden="true">
          <span className="t-metric-xl">{`${done}/${goal}`}</span>
          <span className="ml-1 t-title3 font-bold">{t("buổi", { n: goal })}</span>
        </span>
      </dd>
    </div>
  );
}

/**
 * The workout as Fitness sums one up: time, sets and kg lifted, counting up once as the sheet
 * opens, and the week's sessions as a ring when today's Hôm nay copy is on this device (this
 * session is not in it yet, hence the +1; a reopened one may be, so it gets no ring). Nothing loops
 * and nothing waits for a tap.
 */
function Summary({ a }: { a: ActiveSession }) {
  // Frozen as the sheet opens, so a tap on an answer never moves a figure (or restarts its count).
  const [minutes] = useState(() =>
    Math.max(0, Math.round((Date.now() - Date.parse(a.startedAt)) / 60_000)),
  );
  // ponytail: a reopened session leaves Hôm nay's copy as it was, so the copy may count it; unsure,
  // the ring stays out. Ceiling: one saved on another device and reopened here is counted twice.
  // Upgrade path: the reopen drops the copy (saveCopy("stats", null)).
  const [week] = useState(() => {
    const s = savedStats();
    return s && !finishedIds().includes(a.sessionId)
      ? { done: s.thisWeekDone + 1, goal: s.planned ?? s.weekTarget }
      : null;
  });
  const { sets, volumeKg } = totals(a);
  const kg = Math.round(volumeKg);
  return (
    <section
      aria-label={t("Tóm tắt buổi tập")}
      className="mx-[var(--margin)] mt-6 rounded-3xl bg-sheet-card p-4 record-pop"
    >
      <div className="flex items-center gap-3">
        <DumbbellFillIcon className="size-7 shrink-0 text-training" />
        <div className="min-w-0">
          <p className="t-head text-text">{t(a.plan.nameVi)}</p>
          <p className="t-foot text-text-2">
            {t("{done}/{total} bài xong", { done: doneCount(a), total: a.plan.exercises.length })}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4">
        <Figure
          label={t("Thời gian")}
          value={minutes}
          unit={t("phút")}
          spoken={t("{n} phút", { n: numberVi(minutes) })}
        />
        <Figure
          label={t("Số hiệp")}
          value={sets}
          unit={t("hiệp", { n: sets })}
          spoken={t("{n} hiệp", { n: numberVi(sets) })}
        />
        {kg > 0 && (
          <Figure label={t("Đã nâng")} value={kg} unit="kg" spoken={`${numberVi(kg)} kg`} />
        )}
        {week && week.goal > 0 && <WeekFigure done={week.done} goal={week.goal} />}
      </dl>
    </section>
  );
}

/**
 * End-of-session summary and questions; `onSave` queues session.finish and leaves. Render only
 * while open. The summary reads the session in progress from this device, so it shows only once
 * that read answers (and not at all without one).
 */
export function FinishSheet({
  records = [],
  onSave,
  onClose,
}: {
  /** Records beaten this session, listed above the questions. */
  records?: SessionRecord[];
  onSave: (answers: FinishAnswers) => Promise<void>;
  onClose: () => void;
}) {
  const [srpe, setSrpe] = useState<number | null>(null);
  const [feeling, setFeeling] = useState<FinishAnswers["feeling"]>(null);
  const [jointPain, setJointPain] = useState<"yes" | "no" | null>(null);
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  const [active] = useActiveSession();

  async function save() {
    if (srpe === null) return;
    setStatus("busy");
    try {
      await onSave({ srpe, feeling, jointPain: jointPain === null ? null : jointPain === "yes" });
      // Kept so this session, if reopened, gets no ring from a copy that may count it already.
      if (active) {
        const id = active.sessionId;
        saveCopy(FINISHED, [...finishedIds().filter((x) => x !== id), id].slice(-10));
      }
    } catch {
      setStatus("error");
    }
  }

  return (
    <ModalSheet label={t("Kết thúc buổi")} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle
          onClose={onClose}
          action={
            <GlassButton
              prominent
              aria-label={t("Lưu buổi tập")}
              disabled={srpe === null || status === "busy"}
              onClick={save}
            >
              <CheckIcon />
            </GlassButton>
          }
        >
          {t("Kết thúc buổi")}
        </SheetTitle>
        {active && <Summary a={active} />}
        {records.length > 0 && (
          <Section id="finish-records-title" title={t("Kỷ lục buổi này")} list>
            <ul className="mx-[var(--margin)] space-y-3 rounded-3xl bg-sheet-card p-4">
              {records.map((r) => (
                <li key={r.exerciseId} className="flex items-start gap-3 t-body">
                  <TrophyIcon className="size-6 shrink-0 text-training" />
                  {recordLine(r)}
                </li>
              ))}
            </ul>
          </Section>
        )}
        <EffortPicker legend={t("Buổi tập nặng cỡ nào? (1–10)")} value={srpe} onPick={setSrpe} />
        <Choice
          legend={t("Cảm thấy thế nào?")}
          name="finish-feeling"
          options={[
            ["light", t("Nhẹ")],
            ["ok", t("Vừa")],
            ["hard", t("Nặng")],
          ]}
          value={feeling}
          onChange={setFeeling}
        />
        <Choice
          legend={t("Có đau khớp không?")}
          name="finish-joint-pain"
          options={[
            ["yes", t("Có")],
            ["no", t("Không")],
          ]}
          value={jointPain}
          onChange={setJointPain}
        />
        <Block className="space-y-3">
          {srpe === null && (
            <p className="t-foot text-text-2">{t("Chọn mức nặng từ 1 đến 10 để lưu buổi tập.")}</p>
          )}
          {status === "error" && (
            <p role="alert" className="text-center">
              {t("Không lưu được buổi tập. Thử lại.")}
            </p>
          )}
        </Block>
      </div>
    </ModalSheet>
  );
}
