import type { DayFlagKind, TodayTargets } from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { Block, Button } from "konsta/react";
import { useState } from "react";
import { failureText, putJson } from "../lib/api.ts";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

export const FLAG_WORD: Record<DayFlagKind, string> = {
  sick: "Ốm",
  travel: "Đi xa",
  other: "Nghỉ vì việc khác",
};

/** Marks today ill, away or another break, or clears the mark. Render only while open. */
export function DayFlagSheet({
  current,
  onClose,
}: {
  current: DayFlagKind | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(kind: DayFlagKind | null) {
    setBusy(true);
    setError(null);
    try {
      const targets = await putJson<TodayTargets>("/api/day-flag", { kind });
      queryClient.setQueryData(["targets", "today"], targets);
    } catch (err) {
      setError(failureText(err, "Không lưu được."));
      setBusy(false);
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ["progress"] });
    void queryClient.invalidateQueries({ queryKey: ["stats"] });
    onClose();
  }

  return (
    <ModalSheet label="Hôm nay khác thường" onClose={onClose}>
      <div className="max-h-[85vh] overflow-y-auto">
        <SheetTitle onClose={onClose}>Hôm nay khác thường</SheetTitle>
        <p className="px-4 pt-2 t-sub text-text-2">
          Ngày ốm hoặc đi xa, cân thường lệch vì nước và ăn uống khác ngày thường. Forge sẽ không
          dùng số cân hôm nay để chỉnh calo, và không tính hôm nay là bỏ buổi.
        </p>
        <Block className="space-y-3">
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
