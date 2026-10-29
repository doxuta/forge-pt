import type { Exercise } from "@forge/engine";
import { Block, List, ListItem } from "konsta/react";
import { ExerciseImages } from "./ExerciseImages.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";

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
    <ModalSheet label="Đổi bài" onClose={onClose}>
      <SheetTitle onClose={onClose}>Đổi bài</SheetTitle>
      {options.length === 0 && (
        <p className="px-4 pt-2">Không có bài thay phù hợp với dụng cụ của bạn.</p>
      )}
      {options.length > 0 && (
        <List strong inset colors={SHEET_LIST} className="mt-4">
          {options.map((ex) => (
            <ListItem
              key={ex.id}
              link
              chevronMaterial={false}
              media={<ExerciseImages exerciseId={ex.id} size="sm" />}
              title={ex.id === plannedId ? `${ex.nameVi} (theo kế hoạch)` : ex.nameVi}
              onClick={() => onPick(ex.id)}
            />
          ))}
        </List>
      )}
      <Block></Block>
    </ModalSheet>
  );
}
