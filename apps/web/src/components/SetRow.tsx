import type { PlannedSet, Reason } from "@forge/engine";
import { Button, List, Segmented, SegmentedButton } from "konsta/react";
import { t } from "../lib/i18n.ts";
import { kgText } from "../lib/sessionView.ts";
import { CheckCircleFillIcon, CircleIcon } from "./icons.tsx";
import { FieldRow } from "./ui.tsx";

/** "external" shows kg and RIR, "bodyweight" hides kg, "plyo" hides kg and RIR; seconds hide RIR. */
export type LoadKind = "external" | "bodyweight" | "plyo";
export type SetForm = { kg: string; reps: string; rir: number | null };

const RIR_CHOICES = [0, 1, 2, 3, 4, 5] as const; // 5 is shown as "5+"

type Props = {
  index: number;
  planned: PlannedSet;
  kind: LoadKind;
  /** A hold or a carry: seconds instead of reps, no RIR (spec §4.7). */
  seconds?: boolean;
  /** Load for this set when not done yet: nextLoads first, then the plan. */
  loadKg: number | null;
  /** Load before autoregulation or "Giảm 10%" changed it, or null. */
  adjustedFrom: number | null;
  /** Why the load changed; autoreg.adjust when absent. */
  adjustReason?: Reason;
  done?: { loadKg: number | null; reps: number; rir: number | null };
  /**
   * The exercise the set was logged on, when it is not this page's (logged, then "Đổi bài"): the
   * row names it, so its numbers never read as the new exercise's.
   */
  doneOn?: { name: string; seconds: boolean };
  /** Opens this set's editor; absent on a session that can no longer change. */
  onOpen?: () => void;
  /** The open set's inputs: a logged set saves its changes, a new one logs it. */
  form?: {
    value: SetForm;
    onChange: (f: SetForm) => void;
    onSave: () => void;
    canSave: boolean;
    /** Logged sets only. */
    onDelete?: () => void;
  };
  /** Opens WhySheet with these reasons. */
  onWhy?: (reasons: Reason[]) => void;
};

export function doneText(d: NonNullable<Props["done"]>, seconds = false) {
  const n = d.reps;
  const work = seconds
    ? d.loadKg === null
      ? t("{n} giây", { n })
      : t("{kg} kg × {n} giây", { kg: kgText(d.loadKg), n })
    : d.loadKg === null
      ? t("{n} lần", { n })
      : `${kgText(d.loadKg)} kg × ${n}`;
  return d.rir === null ? work : t("{work} · còn dư {n} lần", { work, n: d.rir });
}

/**
 * One set: what was logged (or the target), the whole row a button that opens its editor. Any set
 * opens, logged or not, in any order; only one is open at a time.
 */
export function SetRow({
  index,
  planned,
  kind,
  seconds = false,
  loadKg,
  adjustedFrom,
  adjustReason,
  done,
  doneOn,
  onOpen,
  form,
  onWhy,
}: Props) {
  const [lo, hi] = planned.targetReps;
  const reps = seconds ? t("{lo}–{hi} giây", { lo, hi }) : t("{lo}–{hi} lần", { lo, hi });
  const target =
    planned.targetRir === null
      ? reps
      : t("{work} · còn dư {n} lần", { work: reps, n: planned.targetRir });
  const summary = done
    ? doneText(done, doneOn?.seconds ?? seconds)
    : kind === "external" && loadKg !== null
      ? `${kgText(loadKg)} kg · ${target}`
      : target;
  const head = (
    <>
      {done ? (
        <CheckCircleFillIcon className="size-[22px] shrink-0 text-training" />
      ) : (
        <CircleIcon className="size-[22px] shrink-0 text-text-3" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block t-body">{t("Hiệp {n}", { n: index + 1 })}</span>
        {/* The secondary colour before and after: a set's target is read mid-session, and the
            tertiary one is 2.5:1 on a dark card. The tick and "Xong" say it is done. */}
        <span className="block t-sub num text-text-2">
          {!done
            ? summary
            : doneOn
              ? t("Xong với {name}: {summary}", { name: doneOn.name, summary })
              : t("Xong: {summary}", { summary })}
        </span>
      </span>
    </>
  );
  return (
    <li className="px-4 py-1 [&+&]:border-t [&+&]:border-separator">
      {onOpen ? (
        <button
          type="button"
          aria-expanded={form !== undefined}
          onClick={onOpen}
          className="press-dim flex min-h-11 w-full items-center gap-3 py-1.5 text-left"
        >
          {head}
        </button>
      ) : (
        <p className="flex min-h-11 items-center gap-3 py-1.5">{head}</p>
      )}
      {form && !done && kind === "external" && loadKg === null && (
        <p className="t-sub text-text-2">
          {seconds
            ? t("Chưa có mức tạ. Chọn mức bạn giữ được {lo}–{hi} giây.", { lo, hi })
            : t("Chưa có mức tạ. Chọn mức bạn làm được {lo}–{hi} lần mà vẫn còn dư khoảng 3 lần.", {
                lo,
                hi,
              })}
        </p>
      )}
      {!done && adjustedFrom !== null && loadKg !== null && (
        <p className="t-sub text-text-2">
          <span>
            {t("Đã chỉnh {from} → {to} kg", { from: kgText(adjustedFrom), to: kgText(loadKg) })}
          </span>{" "}
          <button
            type="button"
            aria-label={t("Cách Forge chỉnh tạ – hiệp {n}", { n: index + 1 })}
            className="press-dim -my-2 px-2 py-3 text-ink"
            onClick={() =>
              onWhy?.([
                adjustReason ?? {
                  ruleId: "autoreg.adjust",
                  params: { from: adjustedFrom, to: loadKg },
                },
              ])
            }
          >
            {t("Cách Forge chỉnh tạ")}
          </button>
        </p>
      )}
      {form && (
        <SetInputs
          kind={kind}
          seconds={seconds}
          index={index}
          logged={done !== undefined}
          {...form}
        />
      )}
    </li>
  );
}

function SetInputs({
  kind,
  seconds,
  index,
  logged,
  value,
  onChange,
  onSave,
  canSave,
  onDelete,
}: NonNullable<Props["form"]> & {
  kind: LoadKind;
  seconds: boolean;
  index: number;
  logged: boolean;
}) {
  const needsRir = kind === "external" && !seconds && value.rir === null;
  // The log keeps 100 at most (parseReps, the DB): a longer hold says so rather than a mute button.
  const overCap = seconds && /^\d+$/.test(value.reps.trim()) && Number(value.reps) > 100;
  const hintId = `rir-hint-${index}`;
  return (
    // data-editor: the screen scrolls the Save button into view above the fixed bar (the margin).
    <div data-editor className="mt-2 scroll-mb-[calc(72px+max(8px,env(safe-area-inset-bottom)))]">
      <List strong inset className="my-2" colors={{ strongBgIos: "bg-card-2" }}>
        {kind === "external" && (
          <FieldRow
            id={`kg-${index}`}
            label={t("Tạ (kg)")}
            // Never type="number": Safari empties "62,5". parseKg reads both "," and ".".
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={value.kg}
            onChange={(e) => onChange({ ...value, kg: e.target.value })}
          />
        )}
        <FieldRow
          id={`reps-${index}`}
          label={seconds ? t("Số giây") : t("Số lần")}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={value.reps}
          onChange={(e) => onChange({ ...value, reps: e.target.value })}
        />
      </List>
      {kind !== "plyo" && !seconds && (
        <fieldset className="my-3">
          <legend className="mb-1 t-sub font-semibold">{t("Còn làm thêm được mấy lần?")}</legend>
          <Segmented strong>
            {RIR_CHOICES.map((n) => (
              <SegmentedButton
                key={n}
                className="min-h-11"
                type="button"
                active={value.rir === n}
                aria-pressed={value.rir === n}
                onClick={() => onChange({ ...value, rir: n })}
              >
                {n === 5 ? "5+" : String(n)}
              </SegmentedButton>
            ))}
          </Segmented>
        </fieldset>
      )}
      {(needsRir || overCap) && (
        <p id={hintId} className="mt-1 t-sub text-text-2">
          {needsRir
            ? t("Chọn số lần còn làm thêm được để lưu hiệp.")
            : t("Ghi được tối đa 100 giây.")}
        </p>
      )}
      <Button
        rounded
        large
        disabled={!canSave}
        onClick={onSave}
        aria-describedby={needsRir || overCap ? hintId : undefined}
      >
        {logged ? t("Lưu thay đổi") : t("Xong hiệp")}
      </Button>
      {onDelete && (
        <Button rounded clear className="mt-2 text-destructive" onClick={onDelete}>
          {t("Xoá hiệp {n}", { n: index + 1 })}
        </Button>
      )}
    </div>
  );
}
