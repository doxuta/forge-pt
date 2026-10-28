import type { Exercise } from "@forge/engine";
import { Block, Button, List, ListButton, Sheet } from "konsta/react";

/** Swap choices come from the plan's substitutes, so this works offline. Render only while open. */
export function SwapSheet({
  options,
  onPick,
  onClose,
}: {
  options: Exercise[];
  onPick: (exerciseId: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet opened backdrop onBackdropClick={onClose} role="dialog" aria-label="Đổi bài">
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
              {ex.nameVi}
            </ListButton>
          ))}
        </List>
      )}
      <Block>
        <Button clear onClick={onClose}>
          Đóng
        </Button>
      </Block>
    </Sheet>
  );
}
