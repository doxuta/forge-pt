import { type FoodLogItem, foodTotals } from "@forge/engine";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";

/** A note after a food change, with the step that takes it back; none for a change that failed. */
export type UndoNote = { text: string; undo?: () => Promise<unknown> };

/** Long enough to glance at the rings and reach "Hoàn tác"; the list on Hôm nay can still delete later. */
export const UNDO_NOTE_MS = 8000;

const BOX =
  "glass pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-full py-1 pr-2 pl-5 t-sub text-text";
const ACTION = "press-dim min-h-11 shrink-0 px-3 t-sub font-semibold text-ink";

/**
 * "Đã thêm Phở bò, khoảng 485 kcal." or, for a batch, "Đã thêm 2 món, …"; no number under Ẩn số.
 * `day` ("hôm qua") when they went to another day than today: "Đã thêm Phở bò cho hôm qua.", as
 * what he then needs to know is where it went; today's rings have not moved.
 */
export function addedText(items: FoodLogItem[], hidden: boolean, day?: string): string {
  const [first] = items;
  const vars = { name: first?.name ?? "", n: items.length };
  const one = items.length === 1;
  if (day)
    return one
      ? t("Đã thêm {name} cho {day}.", { ...vars, day })
      : t("Đã thêm {n} món cho {day}.", { ...vars, day });
  if (hidden) return one ? t("Đã thêm {name}.", vars) : t("Đã thêm {n} món.", vars);
  const { kcal, approx } = foodTotals(items);
  const withKcal = { ...vars, kcal: numberVi(kcal) };
  // One whole line per case: English words them differently, never by gluing fragments.
  if (one)
    return approx
      ? t("Đã thêm {name}, khoảng {kcal} kcal.", withKcal)
      : t("Đã thêm {name}, {kcal} kcal.", withKcal);
  return approx
    ? t("Đã thêm {n} món, khoảng {kcal} kcal.", withKcal)
    : t("Đã thêm {n} món, {kcal} kcal.", withKcal);
}

/**
 * The note in the root's note area (over the tab bar, under any sheet), gone after UNDO_NOTE_MS or
 * when a newer note replaces it.
 */
export function UndoToast({ note, onDone }: { note: UndoNote | null; onDone: () => void }) {
  // A ref, so a new callback on each parent render does not restart the countdown.
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => done.current(), UNDO_NOTE_MS);
    return () => clearTimeout(id);
  }, [note]);

  const host = document.getElementById("toasts");
  if (!note || !host) return null;
  return createPortal(
    <div role="status" className={BOX}>
      <span>{note.text}</span>
      {note.undo && (
        <button
          type="button"
          className={ACTION}
          onClick={() => {
            onDone();
            // A failed undo leaves the line as it is; the list on Hôm nay can still change it.
            note.undo?.().catch(() => {});
          }}
        >
          {t("Hoàn tác")}
        </button>
      )}
    </div>,
    host,
  );
}
