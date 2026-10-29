import { painLight } from "@forge/engine";
import { Block, Button } from "konsta/react";
import { ScalePicker } from "./FinishSheet.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

/** Pain for the set being done (kept as pendingPain until "Xong hiệp"). Render only while open. */
export function PainSheet({
  value,
  canReduce,
  reduceNote = null,
  onPick,
  onSwap,
  onReduce,
  onClose,
}: {
  value: number | null;
  canReduce: boolean;
  /** Why "Giảm 10%" is off (e.g. already the lightest step), shown under it. */
  reduceNote?: string | null;
  onPick: (level: number) => void;
  onSwap: () => void;
  onReduce: () => void;
  onClose: () => void;
}) {
  // Red during a set is pain above 5, the same line the pain.light card draws.
  const red = value !== null && painLight(value, null, false) === "red";
  return (
    <ModalSheet label="Đau ở mức nào? (0–10)" onClose={onClose}>
      <SheetTitle onClose={onClose}>Đau ở mức nào? (0–10)</SheetTitle>
      <Block>
        <p className="mb-3 t-sub text-text-2">0 là không đau, 10 là đau nhất.</p>
        <ScalePicker legend="Mức đau" from={0} to={10} value={value} onPick={onPick} />
        {red && (
          <div className="mt-4 space-y-2">
            <p className="font-semibold">Nên đổi bài hoặc giảm tạ</p>
            <Button rounded large onClick={onSwap}>
              Đổi bài
            </Button>
            <Button rounded large clear disabled={!canReduce} onClick={onReduce}>
              Giảm 10%
            </Button>
            {!canReduce && reduceNote && <p className="t-sub text-text-2">{reduceNote}</p>}
          </div>
        )}
      </Block>
    </ModalSheet>
  );
}
