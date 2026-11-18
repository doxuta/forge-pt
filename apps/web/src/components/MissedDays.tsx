import { addDays, localDate } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "konsta/react";
import { useId, useState } from "react";
import { saveDayMarks } from "../data/dayMarks.ts";
import { failureText } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { dayShort } from "../lib/today.ts";
import type { UndoNote } from "./food/UndoToast.tsx";
import { MoonIcon } from "./icons.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { Section } from "./ui.tsx";

const LATER = "missedDays.later";

/** "T5 12/11 – Hôm qua", or one day alone. */
function span(days: readonly string[], today: string): string {
  const word = (d: string) => (d === addDays(today, -1) ? t("hôm qua") : dayShort(d));
  const first = days.at(-1) ?? "";
  const last = days[0] ?? "";
  return first === last ? word(last) : `${dayShort(first)} – ${word(last)}`;
}

/**
 * "Mấy ngày chưa ghi": the days before today with no dish or no night logged (TodayTargets
 * .unlogged), and one tap to mark them "ăn đủ, ngủ đủ" for a stretch he did not log, with Hoàn
 * tác. His word, not a log: no number is made up, and nothing that reads food or sleep logs counts
 * it. "Để sau" puts the card away until tomorrow.
 */
export function MissedDays({ onNote }: { onNote: (note: UndoNote) => void }) {
  const titleId = useId();
  const queryClient = useQueryClient();
  // Read, never asked for here: TargetCard does that (after the profile check).
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  const today = localDate(new Date());
  const [later, setLater] = useState(() => readCopy<string>(LATER) === today);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const missing = targets?.day === today ? (targets.unlogged ?? []) : [];
  if (later || missing.length === 0) return null;

  const food = missing.filter((d) => d.food).map((d) => d.day);
  const sleep = missing.filter((d) => d.sleep).map((d) => d.day);
  const all = missing.map((d) => d.day);

  async function mark() {
    setBusy(true);
    setFailed(null);
    try {
      // Each day gets only the mark it is missing: a logged night stays a logged night.
      await saveDayMarks(queryClient, food, { food: true });
      await saveDayMarks(queryClient, sleep, { sleep: true });
      onNote({
        text:
          food.length > 0 && sleep.length > 0
            ? t("Đã đánh dấu ăn đủ, ngủ đủ cho {n} ngày.", { n: all.length })
            : food.length > 0
              ? t("Đã đánh dấu ăn đủ cho {n} ngày.", { n: all.length })
              : t("Đã đánh dấu ngủ đủ cho {n} ngày.", { n: all.length }),
        undo: async () => {
          await saveDayMarks(queryClient, food, { food: false });
          await saveDayMarks(queryClient, sleep, { sleep: false });
        },
      });
    } catch (err) {
      setFailed(failureText(err, t("Không lưu được. Thử lại.")));
    } finally {
      setBusy(false);
    }
  }

  const what =
    food.length > 0 && sleep.length > 0
      ? t("Chưa ghi món và giấc ngủ: {days}.", { days: span(all, today) })
      : food.length > 0
        ? t("Chưa ghi món: {days}.", { days: span(food, today) })
        : t("Chưa ghi giấc ngủ: {days}.", { days: span(sleep, today) });
  const action =
    food.length > 0 && sleep.length > 0
      ? t("Ăn đủ, ngủ đủ")
      : food.length > 0
        ? t("Ăn đủ")
        : t("Ngủ đủ");
  return (
    <Section id={titleId} title={t("Mấy ngày chưa ghi")}>
      <div className="rows">
        <div>
          <div className="flex items-start gap-3 px-4 pt-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-fill-3 text-sleep">
              <MoonIcon className="size-[22px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="t-sub text-text">{what}</p>
              <p className="mt-1 t-foot text-text-2">
                {food.length === 0
                  ? // Only nights are missing (always so in "Chỉ cần cân"): no word about eating.
                    t(
                      "Những đêm đó bạn ngủ đủ giấc? Forge chỉ đánh dấu là đã xong, không bịa số liệu và không tính như đã ghi.",
                    )
                  : t(
                      "Những ngày đó bạn ăn đủ chỉ tiêu, ngủ đủ giấc? Forge chỉ đánh dấu là đã xong, không bịa số liệu và không tính như đã ghi.",
                    )}
              </p>
            </div>
          </div>
          <div className="flex gap-2 px-4 pt-3 pb-4">
            <Button rounded className="min-h-11 flex-1" disabled={busy} onClick={() => void mark()}>
              {action}
            </Button>
            <Button
              rounded
              clear
              className="min-h-11 w-auto px-4"
              disabled={busy}
              onClick={() => {
                saveCopy(LATER, today);
                setLater(true);
              }}
            >
              {t("Để sau")}
            </Button>
          </div>
          {failed && (
            <p role="alert" className="px-4 pb-3 t-foot text-destructive">
              {failed}
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}
