import {
  type CheckinStatus,
  localDate,
  type TargetWarning,
  type TodayTargets,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { profileQueryOptions, readProfileFlag } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { EyeIcon, EyeOffIcon, TargetIcon } from "./icons.tsx";
import { CardHeader, Panel } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

const SAVED_TARGETS = "targets";

export const targetsQueryOptions = queryOptions({
  queryKey: ["targets", "today"],
  queryFn: async () => {
    const targets = await api<TodayTargets>("/api/targets/today");
    // Saved for the rings and the weight card on Hôm nay, which still show today's copy offline.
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

const LEARNING = "Forge đang làm quen với cơ thể bạn: cân thêm vài sáng nữa để chỉ tiêu sát hơn.";
const STATUS_TEXT: Partial<Record<CheckinStatus, string>> = {
  calibrating: LEARNING,
  few_weighins: LEARNING,
  too_little_data: LEARNING,
  paused_screening:
    "Theo câu hỏi sức khỏe lúc đầu, Forge giữ chỉ tiêu ở mức ăn đủ để giữ cân, chưa cho ăn ít đi.",
  intake_off: "Chỉ tiêu giữ nguyên theo câu trả lời của bạn về tuần qua.",
  recheck: "Forge nhờ bạn xem lại cách ăn và cách cân trước khi chỉnh tiếp.",
};

const WARNING_TEXT: Record<TargetWarning, string> = {
  fast_loss: "Bạn đang giảm cân nhanh hơn mức nên có. Giảm chậm lại giúp giữ cơ và sức tập.",
  at_floor:
    "Chỉ tiêu đang ở mức thấp nhất Forge cho phép. Nếu thấy mệt, hãy chọn tốc độ chậm hơn trong Cài đặt.",
  lean_cut:
    "Cân nặng của bạn đã khá thấp so với chiều cao. Có thể cân nhắc chuyển sang mục tiêu Thể trạng đẹp.",
};

/** Kidney disease: protein is a ceiling of 0.8 g/kg (spec §8.7), never a target to reach. */
export const KIDNEY_PROTEIN_G_PER_KG = 0.8;

// The macro bar's parts in the activity colours; the legend names each part with its grams, so
// colour never carries the meaning alone.
const MACRO_BG = { protein: "bg-protein", fat: "bg-streak", carb: "bg-workout" } as const;

/** A big figure with its label above and its unit beside. */
function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-2xl bg-card-2 px-3 py-2.5">
      <dt className="text-[13px] font-semibold text-text-2">{label}</dt>
      <dd className="mt-0.5">
        <span className="font-rounded text-[28px] leading-8 font-bold tabular-nums">{value}</span>
        <span className="ml-1 text-[15px] font-semibold text-text-2">{unit}</span>
      </dd>
    </div>
  );
}

/**
 * "Chi tiết chỉ tiêu" on Hôm nay: today's calories and macros, what changes on Monday, and why.
 * The rings and the weight card read its query. Online only: offline or on any error it shows
 * nothing (the rings keep today's saved numbers).
 */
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

  if (!online || isError || !data) return null;
  const n = (x: number) => shown(numberVi(x), hidden);
  const { macros, weekChange } = data;
  const kidney = macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG;
  const protein = kidney ? `tối đa ${n(macros.proteinG)}` : n(macros.proteinG);
  const fiber =
    macros.fiberG > macros.fiberMinG
      ? `${n(macros.fiberMinG)}–${n(macros.fiberG)}`
      : n(macros.fiberMinG);
  const statusText =
    data.surplusHeld && data.status !== "recheck"
      ? "Số cân cho thấy bạn có thể cần ăn nhiều hơn. Trả lời câu hỏi “Tuần qua bạn ăn so với chỉ tiêu thế nào?” ở tab Tuần để Forge tăng tiếp."
      : STATUS_TEXT[data.status];

  // Shares of the energy (4 kcal/g protein and carbs, 9 fat), not of the grams. Targets only: what
  // was eaten and what is left show in "Tóm tắt".
  const parts: { key: keyof typeof MACRO_BG; text: string; kcal: number }[] = [
    { key: "protein", text: `Đạm ${protein} g`, kcal: 4 * macros.proteinG },
    { key: "fat", text: `Béo ${n(macros.fatG)} g`, kcal: 9 * macros.fatG },
    { key: "carb", text: `Tinh bột ${n(macros.carbG)} g`, kcal: 4 * macros.carbG },
  ];
  const totalKcal = parts.reduce((sum, part) => sum + part.kcal, 0);
  const titleId = "chi-tiet-chi-tieu-title";

  return (
    <>
      <Panel id="chi-tiet-chi-tieu" aria-labelledby={titleId} className="scroll-mt-4">
        <CardHeader
          id={titleId}
          Icon={TargetIcon}
          tone="kcal"
          title="Chi tiết chỉ tiêu"
          action={
            <button
              type="button"
              className="-mr-2 flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[15px] text-ink"
              onClick={toggleHidden}
            >
              {hidden ? <EyeIcon className="size-5" /> : <EyeOffIcon className="size-5" />}
              {hidden ? "Hiện số" : "Ẩn số"}
            </button>
          }
        />
        <dl className="mt-2 grid grid-cols-2 gap-3">
          <Stat label="Calo" value={n(data.targetKcal)} unit="kcal" />
          <Stat label={kidney ? "Đạm, tối đa" : "Đạm"} value={n(macros.proteinG)} unit="g" />
        </dl>
        {/* The legend below carries every value; under Ẩn số the bar is an empty track, since
            its widths would give the split away. */}
        <div
          data-testid="macro-bar"
          aria-hidden="true"
          className={`mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full ${hidden ? "bg-card-2" : ""}`}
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
        <div className="mt-3 space-y-2 text-[15px] leading-5">
          <p className="text-text-2">{`Chất xơ ${fiber} g`}</p>
          {statusText && <p>{statusText}</p>}
          {weekChange && !weekChange.undone && (
            <p>{`Chỉ tiêu mới từ thứ Hai: ${n(weekChange.toKcal)} kcal (trước ${n(weekChange.fromKcal)} kcal).`}</p>
          )}
          {data.warnings.map((w) => (
            <p key={w}>{WARNING_TEXT[w]}</p>
          ))}
        </div>
        <button type="button" className={`mt-2 ${LINK_BUTTON}`} onClick={() => setWhyOpen(true)}>
          Vì sao chỉ tiêu này?
        </button>
      </Panel>
      {whyOpen && (
        <WhySheet reasons={whyReasons(data.reasons, hidden)} onClose={() => setWhyOpen(false)} />
      )}
    </>
  );
}
