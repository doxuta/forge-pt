import { localDate, type SleepLog, sleepDay, sleepMinutes } from "@forge/engine";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Block, List } from "konsta/react";
import { type FormEvent, useState } from "react";
import { failureText, postJson } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { CheckIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";
import { FieldRow, GlassButton } from "./ui.tsx";

/** "7 giờ 05" for 425 minutes ("7h 05m" in English). */
export const hoursVi = (minutes: number) =>
  t("{h} giờ {mm}", { h: Math.floor(minutes / 60), mm: String(minutes % 60).padStart(2, "0") });

/** Logs last night (the sheet and Hỏi Forge) and refreshes what shows it. */
export async function saveSleep(
  queryClient: QueryClient,
  body: { bedTime: string; wakeTime: string },
): Promise<void> {
  await postJson<{ sleep: SleepLog }>("/api/sleep", body);
  void queryClient.invalidateQueries({ queryKey: ["progress"] });
  void queryClient.invalidateQueries({ queryKey: ["analysis"] });
  // Hôm nay's "Việc hôm nay" reads last night's sleep from today's targets.
  void queryClient.invalidateQueries({ queryKey: ["targets"] });
}

/** Logs last night: bed and wake on the native time pickers. Render only while open. */
export function SleepSheet({ last, onClose }: { last: SleepLog | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [bedTime, setBed] = useState(last?.bedTime ?? "23:00");
  const [wakeTime, setWake] = useState(last?.wakeTime ?? "06:30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = bedTime !== "" && wakeTime !== "";
  const minutes = valid ? sleepMinutes(bedTime, wakeTime) : null;
  const inRange = minutes !== null && minutes >= 30 && minutes <= 1080;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!inRange || busy) return;
    setBusy(true);
    setError(null);
    try {
      await saveSleep(queryClient, { bedTime, wakeTime });
    } catch (err) {
      setError(failureText(err, t("Không lưu được giấc ngủ.")));
      setBusy(false);
      return;
    }
    onClose();
  }

  return (
    <ModalSheet label={t("Ghi giấc ngủ")} onClose={onClose}>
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
              aria-label={t("Lưu giấc ngủ")}
              disabled={!inRange || busy}
            >
              <CheckIcon />
            </GlassButton>
          }
        >
          {t("Giấc ngủ đêm qua")}
        </SheetTitle>
        <p className="px-4 pt-2 t-sub text-text-2">{t("Ghi lại lần nữa sẽ thay số cũ.")}</p>
        {valid && sleepDay(wakeTime, new Date()) !== localDate(new Date()) && (
          <p className="px-4 pt-2 t-sub text-text-2">
            {t("Giờ dậy chưa tới nên Forge sẽ ghi cho đêm trước.")}
          </p>
        )}
        <List strong inset colors={SHEET_LIST}>
          <FieldRow
            id="sleep-bed"
            label={t("Đi ngủ")}
            type="time"
            value={bedTime}
            onChange={(e) => setBed(e.target.value)}
          />
          <FieldRow
            id="sleep-wake"
            label={t("Thức dậy")}
            type="time"
            value={wakeTime}
            onChange={(e) => setWake(e.target.value)}
          />
        </List>
        <Block className="space-y-2">
          {minutes !== null && inRange && (
            <p role="status">{t("Ngủ {hours}.", { hours: hoursVi(minutes) })}</p>
          )}
          {minutes !== null && !inRange && (
            <p role="alert">{t("Giấc ngủ phải dài từ 30 phút đến 18 tiếng.")}</p>
          )}
          {error && <p role="alert">{error}</p>}
        </Block>
      </form>
    </ModalSheet>
  );
}
