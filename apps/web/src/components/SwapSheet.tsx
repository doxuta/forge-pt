import type { Exercise } from "@forge/engine";
import { Block, Button, List, ListButton } from "konsta/react";
import { ExerciseImages } from "./ExerciseImages.tsx";
import { ModalSheet } from "./ModalSheet.tsx";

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
      <Block>
        <h2 className="text-lg font-semibold">Đổi bài</h2>
        {options.length === 0 && (
          <p className="mt-2">Không có bài thay phù hợp với dụng cụ của bạn.</p>
        )}
      </Block>
      {options.length > 0 && (
        <List strong inset>
          {options.map((ex) => (
            <ListButton key={ex.id} onClick={() => onPick(ex.id)}>
              <span className="flex w-full items-center gap-3 text-left">
                <ExerciseImages exerciseId={ex.id} size="sm" />
                {ex.id === plannedId ? `${ex.nameVi} (theo kế hoạch)` : ex.nameVi}
              </span>
            </ListButton>
          ))}
        </List>
      )}
      <Block>
        <Button clear onClick={onClose}>
          Đóng
        </Button>
      </Block>
    </ModalSheet>
  );
}
