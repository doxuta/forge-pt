import { formatNumberVi as formatKg, type PlannedSet, type Reason } from "@forge/engine";
import { Button, List, ListInput, Segmented, SegmentedButton } from "konsta/react";
import { CheckIcon } from "./icons.tsx";

/** "external" shows kg and RIR, "bodyweight" hides kg, "plyo" hides kg and RIR. */
export type LoadKind = "external" | "bodyweight" | "plyo";
export type SetForm = { kg: string; reps: string; rir: number | null };

const RIR_CHOICES = [0, 1, 2, 3, 4, 5] as const; // 5 is shown as "5+"

type Props = {
  index: number;
  planned: PlannedSet;
  kind: LoadKind;
  /** Load for this set when not done yet: nextLoads first, then the plan. */
  loadKg: number | null;
  /** Load before autoregulation or "Giảm 10%" changed it, or null. */
  adjustedFrom: number | null;
  /** Why the load changed; autoreg.adjust when absent. */
  adjustReason?: Reason;
  done?: { loadKg: number | null; reps: number; rir: number | null };
  /** Only the set being done gets inputs. */
  form?: {
    value: SetForm;
    onChange: (f: SetForm) => void;
    onDone: () => void;
    canDone: boolean;
  };
  /** Opens WhySheet with these reasons. */
  onWhy?: (reasons: Reason[]) => void;
};

export function SetRow({
  index,
  planned,
  kind,
  loadKg,
  adjustedFrom,
  adjustReason,
  done,
  form,
  onWhy,
}: Props) {
  const [lo, hi] = planned.targetReps;
  return (
    <li
      className={`border-b border-separator px-4 py-3 first:rounded-t-[20px] last:rounded-b-[20px] last:border-0 ${done ? "bg-workout/10 dark:bg-workout/20" : ""}`}
    >
      <p className="text-[13px] font-semibold text-text-2">Hiệp {index + 1}</p>
      {done ? (
        <p className="flex items-center gap-2 font-medium">
          {/* A done set reads at a glance: a green check on the workout tint. */}
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-protein-tile text-white"
          >
            <CheckIcon className="size-4" />
          </span>
          {doneText(done)}
        </p>
      ) : (
        <>
          <p>
            {planned.targetRir === null
              ? `${lo}–${hi} lần`
              : `${lo}–${hi} lần · còn dư ${planned.targetRir} lần`}
          </p>
          {kind === "external" && loadKg !== null && (
            <p className="font-semibold">{`${formatKg(loadKg)} kg`}</p>
          )}
          {kind === "external" && loadKg === null && form && (
            <p className="text-[15px] text-text-2">
              {`Chưa có mức tạ cho bài này. Chọn mức tạ mà bạn làm được ${lo}–${hi} lần và còn khoảng 3 lần nữa là hết sức.`}
            </p>
          )}
          {adjustedFrom !== null && loadKg !== null && (
            <p className="text-[15px] text-text-2">
              <span>{`Đã chỉnh ${formatKg(adjustedFrom)} → ${formatKg(loadKg)} kg`}</span>{" "}
              <button
                type="button"
                aria-label={`Cách Forge chỉnh tạ – hiệp ${index + 1}`}
                className="-my-2 px-2 py-3 text-ink underline"
                onClick={() =>
                  onWhy?.([
                    adjustReason ?? {
                      ruleId: "autoreg.adjust",
                      params: { from: adjustedFrom, to: loadKg },
                    },
                  ])
                }
              >
                Cách Forge chỉnh tạ
              </button>
            </p>
          )}
          {form && <SetInputs kind={kind} index={index} {...form} />}
        </>
      )}
    </li>
  );
}

function doneText(d: NonNullable<Props["done"]>) {
  const work = d.loadKg === null ? `${d.reps} lần` : `${formatKg(d.loadKg)} kg × ${d.reps}`;
  return `Xong: ${d.rir === null ? work : `${work} · còn dư ${d.rir} lần`}`;
}

function SetInputs({
  kind,
  index,
  value,
  onChange,
  onDone,
  canDone,
}: NonNullable<Props["form"]> & { kind: LoadKind; index: number }) {
  const needsRir = kind === "external" && value.rir === null;
  const hintId = `rir-hint-${index}`;
  return (
    <div className="mt-2">
      {/* Tinted and outlined, as in the sheets: a list the colour of the card showed no field. */}
      <List strong inset outline className="my-2" colors={{ strongBgIos: "bg-card-2" }}>
        {kind === "external" && (
          <ListInput
            inputId={`kg-${index}`}
            label={<label htmlFor={`kg-${index}`}>Tạ (kg)</label>}
            // Never type="number": Safari empties "62,5". parseKg reads both "," and ".".
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={value.kg}
            onChange={(e: { target: HTMLInputElement }) =>
              onChange({ ...value, kg: e.target.value })
            }
          />
        )}
        <ListInput
          inputId={`reps-${index}`}
          label={<label htmlFor={`reps-${index}`}>Số lần</label>}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value.reps}
          onChange={(e: { target: HTMLInputElement }) =>
            onChange({ ...value, reps: e.target.value })
          }
        />
      </List>
      {kind !== "plyo" && (
        <fieldset className="my-3">
          <legend className="mb-1 text-[15px] font-semibold">Còn làm thêm được mấy lần?</legend>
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
      {needsRir && (
        <p id={hintId} className="mt-1 text-[15px] text-text-2">
          Chọn “Còn làm thêm được mấy lần?” để lưu hiệp. Forge dùng số này để chỉnh tạ.
        </p>
      )}
      <Button
        rounded
        large
        disabled={!canDone}
        onClick={onDone}
        aria-describedby={needsRir ? hintId : undefined}
      >
        Xong hiệp
      </Button>
    </div>
  );
}
