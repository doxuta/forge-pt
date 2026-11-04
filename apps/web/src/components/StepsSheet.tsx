import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Block, List } from "konsta/react";
import { type FormEvent, useState } from "react";
import { failureText, postJson } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";
import { FieldRow, GlassButton } from "./ui.tsx";

/**
 * "8.000", "8,000", "8 000" or "8000" as 8000; null outside 0–100,000 or not a whole number. A
 * separator only ever groups thousands: "7.5" or "8.000,5" is not 75 or 80,005.
 */
export function parseSteps(text: string): number | null {
  const typed = text.trim();
  if (!/^\d+$|^\d{1,3}(?:[.,\s]\d{3})+$/.test(typed)) return null;
  const n = Number(typed.replace(/[.,\s]/g, ""));
  return n <= 100000 ? n : null;
}

/** Logs the daily step average (the sheet and Hỏi Forge) and refreshes Tiến độ. */
export async function saveSteps(queryClient: QueryClient, steps: number): Promise<void> {
  await postJson("/api/steps", { steps });
  void queryClient.invalidateQueries({ queryKey: ["progress"] });
}

/** Logs the daily step average of the last 7 days. Render only while open. */
export function StepsSheet({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const steps = parseSteps(text);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (steps === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      await saveSteps(queryClient, steps);
    } catch (err) {
      setError(failureText(err, t("Không lưu được số bước.")));
      setBusy(false);
      return;
    }
    onClose();
  }

  return (
    <ModalSheet label={t("Ghi bước chân")} onClose={onClose} focusId="steps-avg">
      <form
        className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto"
        onSubmit={onSubmit}
        noValidate
      >
        <SheetTitle
          onClose={onClose}
          action={
            <GlassButton
              prominent
              type="submit"
              aria-label={t("Lưu bước chân")}
              disabled={steps === null || busy}
            >
              <CheckIcon />
            </GlassButton>
          }
        >
          {t("Bước chân")}
        </SheetTitle>
        <p className="px-4 pt-2 t-sub text-text-2">
          {t(
            "Mỗi tuần ghi một lần: số bước trung bình mỗi ngày của tuần qua, xem trong app Sức khỏe.",
          )}
        </p>
        <List strong inset colors={SHEET_LIST}>
          <FieldRow
            id="steps-avg"
            label={t("Bước mỗi ngày")}
            placeholder={numberVi(7500)}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </List>
        <Block>
          {text.trim() !== "" && steps === null && (
            <p role="alert">
              {t("Nhập số bước từ 0 đến {max}, ví dụ {example}.", {
                max: numberVi(100000),
                example: numberVi(7500),
              })}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </Block>
      </form>
    </ModalSheet>
  );
}
