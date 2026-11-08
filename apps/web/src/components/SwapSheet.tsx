import type { Exercise } from "@forge/engine";
import { Block } from "konsta/react";
import { exName, t } from "../lib/i18n.ts";
import { ExerciseImages } from "./ExerciseImages.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

/** Swap choices come from the plan's substitutes, so this works offline. Render only while open. */
export function SwapSheet({
  options,
  plannedId,
  onPick,
  onClose,
}: {
  options: Exercise[];
  /** The item's planned exercise; offered back (and labelled) after a swap. */
  plannedId?: string;
  onPick: (exerciseId: string) => void;
  onClose: () => void;
}) {
  return (
    <ModalSheet label={t("Đổi bài")} onClose={onClose}>
      {/* Konsta's sheet is overflow-hidden: a plyo or core item lists every valid swap (spec §4.2). */}
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle onClose={onClose}>{t("Đổi bài")}</SheetTitle>
        {options.length === 0 && (
          <p className="px-4 pt-2">{t("Không có bài thay phù hợp với dụng cụ của bạn.")}</p>
        )}
        {options.length > 0 && (
          <ul className="mx-[var(--margin)] mt-4 overflow-hidden rounded-3xl bg-sheet-card">
            {options.map((ex) => (
              <li key={ex.id} className="[&+&]:border-t [&+&]:border-separator">
                <button type="button" className="row" onClick={() => onPick(ex.id)}>
                  <ExerciseImages exerciseId={ex.id} size="sm" />
                  <span className="min-w-0 flex-1">
                    {ex.id === plannedId
                      ? t("{name} (theo kế hoạch)", { name: exName(ex, ex.id) })
                      : exName(ex, ex.id)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Block></Block>
      </div>
    </ModalSheet>
  );
}
