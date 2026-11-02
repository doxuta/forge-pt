import { addDays, type DayFlagKind, ddmm, localDate, type TodayTargets } from "@forge/engine";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Block, Button } from "konsta/react";
import { useState } from "react";
import { failureText, putJson } from "../lib/api.ts";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

export const FLAG_WORD: Record<DayFlagKind, string> = {
  sick: "Ốm",
  travel: "Đi xa",
  other: "Nghỉ vì việc khác",
};

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const dayWord = (day: string, today: string) =>
  day === today
    ? "Hôm nay"
    : day === addDays(today, -1)
      ? "Hôm qua"
      : `${WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()]} ${ddmm(day)}`;

/** Marks (or clears, null) a day (the sheet and Hỏi Forge) and refreshes what reads it. */
export async function saveDayFlag(
  queryClient: QueryClient,
  kind: DayFlagKind | null,
  day: string,
): Promise<void> {
  const targets = await putJson<TodayTargets>("/api/day-flag", { kind, day });
  queryClient.setQueryData(["targets", "today"], targets);
  void queryClient.invalidateQueries({ queryKey: ["progress"] });
  void queryClient.invalidateQueries({ queryKey: ["stats"] });
}

/**
 * Marks today or one of the 6 days before ill, away or another break, or clears the mark.
 * Render only while open.
 */
export function DayFlagSheet({
  flags,
  onClose,
}: {
  flags: ReadonlyArray<{ day: string; kind: DayFlagKind }>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const today = localDate(new Date());
  const [day, setDay] = useState(today);
  const current = flags.find((f) => f.day === day)?.kind ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(kind: DayFlagKind | null) {
    setBusy(true);
    setError(null);
    try {
      await saveDayFlag(queryClient, kind, day);
    } catch (err) {
      setError(failureText(err, "Không lưu được."));
      setBusy(false);
      return;
    }
    onClose();
  }

  return (
    <ModalSheet label="Ngày khác thường" onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle onClose={onClose}>Ngày khác thường</SheetTitle>
        <p className="px-4 pt-2 t-sub text-text-2">
          Ngày ốm hoặc đi xa, cân thường lệch vì nước và ăn uống khác ngày thường. Forge sẽ không
          dùng số cân ngày đó để chỉnh calo, không tính ngày đó là bỏ buổi, và buổi đầu sau ngày ốm
          sẽ nhẹ hơn một chút.
        </p>
        <Block className="space-y-3">
          <label className="flex min-h-11 items-center justify-between gap-3 t-body">
            <span>Ngày</span>
            <select
              className="rounded-xl bg-card px-3 py-2 t-body text-text"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            >
              {Array.from({ length: 7 }, (_, i) => addDays(today, -i)).map((d) => (
                <option key={d} value={d}>
                  {`${dayWord(d, today)}${flags.some((f) => f.day === d) ? " (đã đánh dấu)" : ""}`}
                </option>
              ))}
            </select>
          </label>
          {(Object.keys(FLAG_WORD) as DayFlagKind[]).map((kind) => (
            <Button
              key={kind}
              large
              rounded
              tonal={current !== kind}
              type="button"
              className="min-h-11"
              aria-pressed={current === kind}
              disabled={busy}
              onClick={() => void pick(kind)}
            >
              {FLAG_WORD[kind]}
            </Button>
          ))}
          {current && (
            <Button
              large
              rounded
              clear
              type="button"
              className="min-h-11"
              disabled={busy}
              onClick={() => void pick(null)}
            >
              Bỏ đánh dấu
            </Button>
          )}
          {error && <p role="alert">{error}</p>}
        </Block>
      </div>
    </ModalSheet>
  );
}
