import { Block, Button } from "konsta/react";
import { useState } from "react";
import type { SessionRecord } from "../data/db.ts";
import { CHOICE } from "../lib/classes.ts";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { Choice } from "./onboarding/Choice.tsx";
import { recordLine } from "./RecordCelebration.tsx";

export type FinishAnswers = {
  srpe: number;
  feeling: "light" | "ok" | "hard" | null;
  jointPain: boolean | null;
};

const EFFORTS = Array.from({ length: 10 }, (_, i) => i + 1);

/** A required 1–10 effort score (session RPE), named by its legend. */
export function EffortPicker({
  legend,
  value,
  onPick,
}: {
  legend: string;
  value: number | null;
  onPick: (n: number) => void;
}) {
  return (
    <fieldset className="px-4">
      <legend className="pt-6 pb-2 font-semibold">{legend}</legend>
      <div className="grid grid-cols-5 gap-2">
        {EFFORTS.map((n) => (
          <Button
            rounded
            key={n}
            tonal={value !== n}
            colors={CHOICE}
            aria-pressed={value === n}
            onClick={() => onPick(n)}
          >
            {String(n)}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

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
        <SheetTitle>Kết thúc buổi</SheetTitle>
        {records.length > 0 && (
          <section className="px-4 pt-4">
            <h3 className="font-semibold">Kỷ lục buổi này</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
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
          <Button rounded large disabled={srpe === null || status === "busy"} onClick={save}>
            Lưu buổi tập
          </Button>
          {status === "error" && (
            <p role="alert" className="text-center">
              Không lưu được buổi tập. Thử lại.
            </p>
          )}
          <Button rounded clear onClick={onClose}>
            Quay lại
          </Button>
        </Block>
      </div>
    </ModalSheet>
  );
}
