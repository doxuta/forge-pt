import { Block, Segmented, SegmentedButton } from "konsta/react";
import { useState } from "react";
import type { SessionRecord } from "../data/db.ts";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { Choice } from "./onboarding/Choice.tsx";
import { recordLine } from "./RecordCelebration.tsx";
import { GlassButton } from "./ui.tsx";

export type FinishAnswers = {
  srpe: number;
  feeling: "light" | "ok" | "hard" | null;
  jointPain: boolean | null;
};

const EFFORTS = Array.from({ length: 10 }, (_, i) => i + 1);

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

/** End-of-session questions; `onSave` queues session.finish and leaves. Render only while open. */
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

  async function save() {
    if (srpe === null) return;
    setStatus("busy");
    try {
      await onSave({ srpe, feeling, jointPain: jointPain === null ? null : jointPain === "yes" });
    } catch {
      setStatus("error");
    }
  }

  return (
    <ModalSheet label="Kết thúc buổi" onClose={onClose}>
      <div className="max-h-[85vh] overflow-y-auto">
        <SheetTitle
          onClose={onClose}
          action={
            <GlassButton
              prominent
              aria-label="Lưu buổi tập"
              disabled={srpe === null || status === "busy"}
              onClick={save}
            >
              <CheckIcon />
            </GlassButton>
          }
        >
          Kết thúc buổi
        </SheetTitle>
        {records.length > 0 && (
          <section className="px-[calc(var(--margin)+16px)] pt-8">
            <h3 className="t-head text-text-2">Kỷ lục buổi này</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {records.map((r) => (
                <li key={r.exerciseId}>{recordLine(r)}</li>
              ))}
            </ul>
          </section>
        )}
        <EffortPicker legend="Buổi tập nặng cỡ nào? (1–10)" value={srpe} onPick={setSrpe} />
        <Choice
          legend="Cảm giác"
          name="finish-feeling"
          options={[
            ["light", "Nhẹ"],
            ["ok", "Vừa"],
            ["hard", "Nặng"],
          ]}
          value={feeling}
          onChange={setFeeling}
        />
        <Choice
          legend="Có đau khớp không?"
          name="finish-joint-pain"
          options={[
            ["yes", "Có"],
            ["no", "Không"],
          ]}
          value={jointPain}
          onChange={setJointPain}
        />
        <Block className="space-y-3">
          {srpe === null && (
            <p className="t-foot text-text-2">Chọn mức nặng từ 1 đến 10 để lưu buổi tập.</p>
          )}
          {status === "error" && (
            <p role="alert" className="text-center">
              Không lưu được buổi tập. Thử lại.
            </p>
          )}
        </Block>
      </div>
    </ModalSheet>
  );
}
