import { isNewPain, type PainKind, painLight } from "@forge/engine";
import { Block, Button } from "konsta/react";
import { ScalePicker } from "./FinishSheet.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { Choice } from "./onboarding/Choice.tsx";

const KINDS = [
  ["acute", "Đau mới hoặc khác lạ"],
  ["chronic", "Đau đã lâu, quen thuộc, không nặng thêm"],
] as const;

/** Pain for the set being done (kept as pendingPain until "Xong hiệp"). Render only while open. */
export function PainSheet({
  value,
  kind,
  canReduce,
  reduceNote = null,
  canSwap,
  onPick,
  onKind,
  onSwap,
  onSkip,
  onReduce,
  onClose,
}: {
  value: number | null;
  /** The answer to "Đau này mới hay đã lâu?"; null until answered. */
  kind: PainKind | null;
  canReduce: boolean;
  /** Why "Giảm 10%" is off (e.g. already the lightest step), shown under it. */
  reduceNote?: string | null;
  /** False when no swap is left that spares the painful muscles (new pain filters them out). */
  canSwap: boolean;
  onPick: (level: number) => void;
  onKind: (kind: PainKind) => void;
  onSwap: () => void;
  /** Drops the exercise: its open sets stay unlogged. */
  onSkip: () => void;
  onReduce: () => void;
  onClose: () => void;
}) {
  // Red during a set is pain above 5, the same line the pain.light card draws.
  const red = value !== null && painLight(value, null, false) === "red";
  // New pain, or long-standing pain at the ceiling: avoid the area, do not just lighten the lift.
  const fresh = isNewPain(value, kind);
  const swap = (
    <Button rounded large onClick={onSwap}>
      Đổi bài
    </Button>
  );
  const reduce = (
    <>
      <Button rounded large clear disabled={!canReduce} onClick={onReduce}>
        Giảm 10%
      </Button>
      {!canReduce && reduceNote && <p className="t-sub text-text-2">{reduceNote}</p>}
    </>
  );
  return (
    <ModalSheet label="Đau ở mức nào? (0–10)" onClose={onClose}>
      <SheetTitle onClose={onClose}>Đau ở mức nào? (0–10)</SheetTitle>
      <Block>
        <p className="mb-3 t-sub text-text-2">0 là không đau, 10 là đau nhất.</p>
        <ScalePicker legend="Mức đau" from={0} to={10} value={value} onPick={onPick} />
      </Block>
      {value !== null && value > 0 && (
        <>
          <Choice
            legend="Đau này mới hay đã lâu?"
            name="pain-kind"
            options={KINDS}
            value={kind}
            onChange={onKind}
          />
          <Block>
            <p className="t-sub text-text-2">
              Đau mới: mới chấn thương, sưng, đau tăng dần, tê hay yếu, hoặc đau nhói.
            </p>
            {fresh && (
              <div className="mt-4 space-y-2">
                {kind === "chronic" && (
                  <p className="t-sub">
                    Đau đã lâu mà lên tới mức này thì Forge xem như đau mới, không còn là đau chịu
                    được.
                  </p>
                )}
                <p className="font-semibold">
                  Dừng bài này; nếu đổi, chọn bài không làm đau chỗ đó
                </p>
                <p className="t-sub">
                  Nên đi khám bác sĩ hoặc chuyên viên vật lý trị liệu. Các buổi sau Forge chọn bài
                  không dùng chính nhóm cơ này trong 7 ngày.
                </p>
                {canSwap ? (
                  swap
                ) : (
                  <p className="t-sub">Không còn bài thay nào tránh được chỗ đau này.</p>
                )}
                <Button rounded large clear={canSwap} onClick={onSkip}>
                  Bỏ bài này
                </Button>
              </div>
            )}
            {kind === "chronic" && !fresh && (
              <div className="mt-4 space-y-2">
                <p className="font-semibold">Không cần bỏ bài, chỉ cần nhẹ đi</p>
                <p className="t-sub">
                  Giảm tạ, làm biên độ ngắn hơn hoặc đổi kiểu bài, sao cho đau ở mức chịu được và về
                  mức thường trong khoảng 24 giờ.
                </p>
                {reduce}
                {swap}
              </div>
            )}
            {kind === null && red && (
              <div className="mt-4 space-y-2">
                <p className="font-semibold">Nên đổi bài hoặc giảm tạ</p>
                {swap}
                {reduce}
              </div>
            )}
          </Block>
        </>
      )}
    </ModalSheet>
  );
}
