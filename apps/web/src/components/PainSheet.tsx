import { painLight } from "@forge/engine";
import { Block, Button } from "konsta/react";
import { ModalSheet } from "./ModalSheet.tsx";

const LEVELS = Array.from({ length: 11 }, (_, i) => i);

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
      <Block>
        <h2 className="mb-3 text-lg font-semibold">Đau ở mức nào? (0–10)</h2>
        <div className="grid grid-cols-6 gap-2">
          {LEVELS.map((n) => (
            <Button
              key={n}
              outline={value !== n}
              aria-pressed={value === n}
              onClick={() => onPick(n)}
            >
              {String(n)}
            </Button>
          ))}
        </div>
        {red && (
          <div className="mt-4 space-y-2">
            <p className="font-semibold">Nên đổi bài hoặc giảm tạ</p>
            <Button large onClick={onSwap}>
              Đổi bài
            </Button>
            <Button large outline disabled={!canReduce} onClick={onReduce}>
              Giảm 10%
            </Button>
            {!canReduce && reduceNote && <p className="text-sm">{reduceNote}</p>}
          </div>
        )}
        <Button clear className="mt-3" onClick={onClose}>
          Đóng
        </Button>
      </Block>
    </ModalSheet>
  );
}
