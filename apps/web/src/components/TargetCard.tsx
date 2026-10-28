import {
  type CheckinStatus,
  formatNumberVi,
  type TargetWarning,
  type TodayTargets,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { Button, Card } from "konsta/react";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { profileQueryOptions, readProfileFlag } from "../lib/onboarding.ts";
import { useOnline } from "./OfflineBadge.tsx";
import { WeighInSheet } from "./WeighInSheet.tsx";
import { WhySheet } from "./WhySheet.tsx";

export const targetsQueryOptions = queryOptions({
  queryKey: ["targets", "today"],
  queryFn: () => api<TodayTargets>("/api/targets/today"),
  retry: false,
});

const CALIBRATING = "Đang hiệu chỉnh theo cân nặng của bạn.";
const STATUS_TEXT: Partial<Record<CheckinStatus, string>> = {
  calibrating: CALIBRATING,
  few_weighins: CALIBRATING,
  too_little_data: CALIBRATING,
  paused_screening: "Chỉ tiêu giữ ở mức duy trì theo kết quả sàng lọc sức khỏe.",
  intake_off: "Chỉ tiêu giữ nguyên theo câu trả lời của bạn về tuần qua.",
  recheck: "Forge nhờ bạn kiểm tra lại cách ăn và cách cân trước khi chỉnh tiếp.",
};

const WARNING_TEXT: Record<TargetWarning, string> = {
  fast_loss: "Bạn đang giảm cân nhanh hơn mức nên có. Giảm chậm lại giúp giữ cơ và sức tập.",
  at_floor: "Chỉ tiêu đang ở mức sàn an toàn. Nếu thấy mệt, hãy chọn tốc độ chậm hơn.",
  lean_cut:
    "Cân nặng của bạn đã khá thấp so với chiều cao. Có thể cân nhắc chuyển sang mục tiêu Thể trạng đẹp.",
};

const KIDNEY_PROTEIN_G_PER_KG = 0.8;
const kgText = (kg: number) => formatNumberVi(Math.round(kg * 10) / 10);
const LINK_BUTTON = "block min-h-11 w-full py-2 text-center text-accent underline";

/** Today's calories, macros and morning weigh-in on Hôm nay. Online only: offline or on any error it shows nothing. */
export function TargetCard() {
  const online = useOnline();
  const { user } = useRouteContext({ from: "/_app" });
  const profile = useQuery(profileQueryOptions);
  // As NextSessionCard: a brand-new user is sent to onboarding without a 409 first.
  const waitForProfile =
    readProfileFlag(user.id) === null && (profile.isPending || profile.data?.profile === null);
  const { data, isError } = useQuery({ ...targetsQueryOptions, enabled: !waitForProfile });
  const [hidden, toggleHidden] = useHiddenNumbers();
  const [whyOpen, setWhyOpen] = useState(false);
  const [weighOpen, setWeighOpen] = useState(false);

  if (!online || isError || !data) return null;
  const n = (x: number) => shown(String(x), hidden);
  const kg = (x: number) => shown(kgText(x), hidden);
  const { macros, weekChange, weighIn, trendKg } = data;
  const protein =
    macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG
      ? `tối đa ${n(macros.proteinG)}`
      : n(macros.proteinG);
  const fiber =
    macros.fiberG > macros.fiberMinG
      ? `${n(macros.fiberMinG)}–${n(macros.fiberG)}`
      : n(macros.fiberMinG);
  const statusText =
    data.surplusHeld && data.status !== "recheck"
      ? "Cân cho thấy bạn có thể cần nhiều calo hơn. Trả lời câu hỏi ăn so với chỉ tiêu ở Kế hoạch tuần để Forge tăng tiếp."
      : STATUS_TEXT[data.status];

  return (
    <>
      <Card header="Chỉ tiêu hôm nay" role="region" aria-label="Chỉ tiêu hôm nay">
        <div className="space-y-2">
          <p className="text-lg font-semibold">{`${n(data.targetKcal)} kcal · ${protein} g đạm`}</p>
          <p>{`Béo ${n(macros.fatG)} g · tinh bột ${n(macros.carbG)} g · chất xơ ${fiber} g`}</p>
          {statusText && <p>{statusText}</p>}
          {weekChange && !weekChange.undone && (
            <p>{`Chỉ tiêu mới từ thứ Hai: ${n(weekChange.toKcal)} kcal (trước ${n(weekChange.fromKcal)} kcal).`}</p>
          )}
          {data.warnings.map((w) => (
            <p key={w}>{WARNING_TEXT[w]}</p>
          ))}
          {weighIn && (
            <p>{`Cân sáng nay: ${kg(weighIn.kg)} kg${weighIn.status === "excluded" ? " (chưa tính, cần xác nhận)" : ""}`}</p>
          )}
          {trendKg !== null && <p>{`Cân xu hướng: ${kg(trendKg)} kg`}</p>}
        </div>
        <Button
          large
          type="button"
          className="mt-4 min-h-11"
          outline={weighIn !== null}
          onClick={() => setWeighOpen(true)}
        >
          {weighIn ? "Sửa cân hôm nay" : "Cân hôm nay"}
        </Button>
        <button type="button" className={`mt-2 ${LINK_BUTTON}`} onClick={() => setWhyOpen(true)}>
          Vì sao chỉ tiêu này?
        </button>
        <button type="button" className={LINK_BUTTON} onClick={toggleHidden}>
          {hidden ? "Hiện số" : "Ẩn số"}
        </button>
      </Card>
      {whyOpen && (
        <WhySheet reasons={whyReasons(data.reasons, hidden)} onClose={() => setWhyOpen(false)} />
      )}
      {weighOpen && <WeighInSheet today={weighIn} onClose={() => setWeighOpen(false)} />}
    </>
  );
}
