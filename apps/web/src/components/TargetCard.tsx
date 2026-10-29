import {
  type CheckinStatus,
  formatNumberVi,
  localDate,
  type TargetWarning,
  type TodayTargets,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { Button, Card } from "konsta/react";
import { type ComponentType, useId, useState } from "react";
import { api } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { profileQueryOptions, readProfileFlag } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { EyeIcon, EyeOffIcon, TrendDownIcon, TrendFlatIcon, TrendUpIcon } from "./icons.tsx";
import { WeighInSheet } from "./WeighInSheet.tsx";
import { WhySheet } from "./WhySheet.tsx";

const SAVED_TARGETS = "targets";

export const targetsQueryOptions = queryOptions({
  queryKey: ["targets", "today"],
  queryFn: async () => {
    const targets = await api<TodayTargets>("/api/targets/today");
    // Saved for the rings on Hôm nay, which still show today's targets offline.
    saveCopy(SAVED_TARGETS, targets);
    return targets;
  },
  retry: false,
});

/** Today's targets as last fetched on this device; null for another day's copy or none. */
export function savedTargets(): TodayTargets | null {
  const saved = readCopy<TodayTargets>(SAVED_TARGETS);
  return saved?.day === localDate(new Date()) ? saved : null;
}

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

/** Kidney disease: protein is a ceiling of 0.8 g/kg (spec §8.7), never a target to reach. */
export const KIDNEY_PROTEIN_G_PER_KG = 0.8;
const kgText = (kg: number) => formatNumberVi(Math.round(kg * 10) / 10);

// Categorical slots run through the dataviz palette validator (light, on white): orange, yellow,
// blue pass the colour-blind and normal-vision checks; yellow is under 3:1, so the legend always
// names each part with its grams.
const MACRO_BG = { protein: "bg-[#e8590c]", fat: "bg-[#eda100]", carb: "bg-[#2a78d6]" } as const;

/** A big figure with its label above and its unit beside. */
function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-2xl bg-bg px-3 py-2.5">
      <dt className="text-[13px] text-text/65">{label}</dt>
      <dd className="mt-0.5 text-[1.75rem] leading-tight font-semibold">
        {value}
        <span className="ml-1 text-[15px] font-normal text-text/65">{unit}</span>
      </dd>
    </div>
  );
}

const TREND_ICON: Record<"up" | "down" | "flat", ComponentType<{ className?: string }>> = {
  up: TrendUpIcon,
  down: TrendDownIcon,
  flat: TrendFlatIcon,
};

/** The trend weight and, once the 14-day rate is known, which way it is heading (as on Tiến độ). */
function TrendLine({ kg, rate, hidden }: { kg: string; rate: number | null; hidden: boolean }) {
  const way = rate === null ? null : Math.abs(rate) < 0.01 ? "flat" : rate > 0 ? "up" : "down";
  const Icon = way && TREND_ICON[way];
  return (
    <p className="flex items-start gap-2">
      {Icon && <Icon className="mt-0.5 size-5 shrink-0 text-accent" />}
      {/* One text block beside the icon, so a wrapped rate lines up under the weight. */}
      <span>
        <span>{`Cân xu hướng: ${kg} kg`}</span>
        {rate !== null && (
          <>
            <span aria-hidden="true" className="text-text/70">
              {" · "}
            </span>
            <span className="text-text/70">
              {way === "flat"
                ? "gần như không đổi"
                : `${way === "up" ? "tăng" : "giảm"} ${shown(formatNumberVi(Math.abs(rate)), hidden)} kg mỗi tuần`}
            </span>
          </>
        )}
      </span>
    </p>
  );
}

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
  const titleId = useId();

  if (!online || isError || !data) return null;
  const n = (x: number) => shown(String(x), hidden);
  const kg = (x: number) => shown(kgText(x), hidden);
  const { macros, weekChange, weighIn, trendKg } = data;
  const kidney = macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG;
  const protein = kidney ? `tối đa ${n(macros.proteinG)}` : n(macros.proteinG);
  const fiber =
    macros.fiberG > macros.fiberMinG
      ? `${n(macros.fiberMinG)}–${n(macros.fiberG)}`
      : n(macros.fiberMinG);
  const statusText =
    data.surplusHeld && data.status !== "recheck"
      ? "Cân cho thấy bạn có thể cần nhiều calo hơn. Trả lời câu hỏi ăn so với chỉ tiêu ở Kế hoạch tuần để Forge tăng tiếp."
      : STATUS_TEXT[data.status];

  // Shares of the energy (4 kcal/g protein and carbs, 9 fat), not of the grams. Targets only: what
  // was eaten and what is left show in "Ăn uống hôm nay".
  const parts: { key: keyof typeof MACRO_BG; text: string; kcal: number }[] = [
    { key: "protein", text: `Đạm ${protein} g`, kcal: 4 * macros.proteinG },
    { key: "fat", text: `Béo ${n(macros.fatG)} g`, kcal: 9 * macros.fatG },
    { key: "carb", text: `Tinh bột ${n(macros.carbG)} g`, kcal: 4 * macros.carbG },
  ];
  const totalKcal = parts.reduce((sum, part) => sum + part.kcal, 0);

  return (
    <>
      <Card raised role="region" aria-labelledby={titleId}>
        <div className="-mt-1 flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-[17px] font-semibold">
            Chỉ tiêu hôm nay
          </h2>
          <button
            type="button"
            className="-mr-2 flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[15px] text-accent"
            onClick={toggleHidden}
          >
            {hidden ? <EyeIcon className="size-5" /> : <EyeOffIcon className="size-5" />}
            {hidden ? "Hiện số" : "Ẩn số"}
          </button>
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-3">
          <Stat label="Calo" value={n(data.targetKcal)} unit="kcal" />
          <Stat label={kidney ? "Đạm, tối đa" : "Đạm"} value={n(macros.proteinG)} unit="g" />
        </dl>
        {/* The legend below carries every value; under Ẩn số the bar is an empty track, since
            its widths would give the split away. */}
        <div
          data-testid="macro-bar"
          aria-hidden="true"
          className={`mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full ${hidden ? "bg-black/[0.06]" : ""}`}
        >
          {!hidden &&
            totalKcal > 0 &&
            parts.map((part) => (
              <span
                key={part.key}
                className={`h-full ${MACRO_BG[part.key]}`}
                style={{ width: `${Math.round((part.kcal / totalKcal) * 1000) / 10}%` }}
              />
            ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
          {parts.map((part) => (
            <li key={part.key} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`size-2.5 shrink-0 rounded-full ${MACRO_BG[part.key]}`}
              />
              {part.text}
            </li>
          ))}
        </ul>
        <div className="mt-2 space-y-2 text-[15px]">
          <p className="text-text/70">{`Chất xơ ${fiber} g`}</p>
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
          {trendKg !== null && (
            <TrendLine kg={kg(trendKg)} rate={data.rateKgPerWeek} hidden={hidden} />
          )}
        </div>
        <Button
          large
          rounded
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
      </Card>
      {whyOpen && (
        <WhySheet reasons={whyReasons(data.reasons, hidden)} onClose={() => setWhyOpen(false)} />
      )}
      {weighOpen && <WeighInSheet today={weighIn} onClose={() => setWeighOpen(false)} />}
    </>
  );
}
