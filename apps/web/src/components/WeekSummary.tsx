import type { BodyVerdict, VerdictKind, WeekCheck } from "@forge/engine";
import { useNavigate } from "@tanstack/react-router";
import { formatSigned } from "../lib/numbers.ts";
import {
  CheckIcon,
  DumbbellIcon,
  FlameIcon,
  MealIcon,
  MoonIcon,
  RulerIcon,
  ScaleIcon,
} from "./icons.tsx";
import { hoursVi } from "./SleepSheet.tsx";
import { ActionRow, Section } from "./ui.tsx";

const HEADLINE: Record<VerdictKind, string> = {
  unclear: "Cần thêm vài tuần cân để Forge đánh giá.",
  lean_gain: "Đang lên cơ đúng hướng.",
  mixed_gain: "Đang lên cả cơ lẫn mỡ.",
  fat_gain: "Đang lên cân nhưng phần lớn là mỡ.",
  gain_unknown: "Đang lên cân, chưa rõ là cơ hay mỡ.",
  not_gaining: "Cân chưa lên.",
  fat_loss: "Đang giảm mỡ mà vẫn giữ được sức.",
  muscle_risk: "Đang giảm cân nhưng sức nâng giảm: có thể đang mất cơ.",
  not_losing: "Cân chưa giảm.",
  recomp_on_track: "Cơ đang lên, eo không tăng: đúng hướng.",
  recomp_fat: "Vòng eo đang tăng.",
  recomp_slow: "Chưa thấy thay đổi rõ.",
};

/** What a row is about, which picks its glyph and colour. */
type Metric = "weight" | "waist" | "training" | "kcal" | "protein" | "sleep" | "keep";
type Action = { text: string; metric: Metric; to?: "goal" | "/so-do"; label?: string };

// Literal class names, so Tailwind finds them: each row's glyph in its metric's colour, the same
// glyphs as Hôm nay's checklist (the colour standard in styles.css). "keep" has no metric.
const GLYPH: Record<Metric, [Icon: typeof ScaleIcon, colour: string]> = {
  weight: [ScaleIcon, "text-body"],
  waist: [RulerIcon, "text-body"],
  training: [DumbbellIcon, "text-training"],
  kcal: [FlameIcon, "text-nutrition"],
  protein: [MealIcon, "text-protein"],
  sleep: [MoonIcon, "text-sleep"],
  keep: [CheckIcon, "text-text-2"],
};
// A row's figure: its metric's AA shade.
const FIGURE = {
  weight: "text-body-text",
  waist: "text-body-text",
  training: "text-training-text",
} as const;

function Glyph({ metric }: { metric: Metric }) {
  const [Icon, colour] = GLYPH[metric];
  return (
    <span aria-hidden="true" className={`mt-0.5 shrink-0 ${colour}`}>
      <Icon className="size-[17px]" />
    </span>
  );
}

/**
 * The one thing to do next week: the body's direction first (it says whether the plan works),
 * then the habit furthest off, then what is missing to judge. Never more than one.
 */
export function nextAction(v: BodyVerdict, c: WeekCheck, rate: number): Action {
  const goals = { to: "goal" as const, label: "Đổi mục tiêu" };
  if (v.kind === "fat_gain")
    return rate > 0.25
      ? {
          text: "Giảm tốc độ tăng cân xuống 0,25%/tuần để lên ít mỡ hơn.",
          metric: "weight",
          ...goals,
        }
      : {
          text: 'Cân đang lên chậm nhất rồi mà vẫn tăng mỡ: cân nhắc chọn "Thể trạng đẹp" (ăn ở mức giữ cân, tập như tăng cân).',
          metric: "weight",
          ...goals,
        };
  if (v.kind === "muscle_risk")
    return {
      text: "Ăn đủ đạm mỗi ngày và giảm cân chậm lại để giữ cơ.",
      metric: "protein",
      ...goals,
    };
  if (c.sessions.mark === "low")
    return {
      text: `Tập đủ buổi: tuần qua mới tập ${c.sessions.done}/${c.sessions.planned} ngày.`,
      metric: "training",
    };
  if (c.kcal.mark === "low" && c.kcal.avg !== null && c.kcal.target !== null)
    return {
      text: `Ăn đủ calo: tuần qua trung bình ${c.kcal.avg} / ${c.kcal.target} kcal mỗi ngày (hoặc bạn ghi thiếu món).`,
      metric: "kcal",
    };
  if (c.kcal.mark === "high" && c.kcal.avg !== null && c.kcal.target !== null)
    return {
      text: `Bớt ăn dư: tuần qua trung bình ${c.kcal.avg} / ${c.kcal.target} kcal mỗi ngày.`,
      metric: "kcal",
    };
  if (c.protein.mark === "low" && c.protein.avg !== null && c.protein.target !== null)
    return {
      text: `Ăn thêm đạm: tuần qua trung bình ${c.protein.avg} / ${c.protein.target} g mỗi ngày.`,
      metric: "protein",
    };
  if (c.sleep.mark === "low" && c.sleep.avgMinutes !== null)
    return {
      text: `Ngủ đủ 7 tiếng: tuần qua trung bình ${hoursVi(c.sleep.avgMinutes)} mỗi đêm. Ngủ ít làm lên cơ chậm hơn.`,
      metric: "sleep",
    };
  if (v.kind === "gain_unknown" || (v.waistChange === null && v.kind !== "unclear"))
    return {
      text: "Đo vòng eo và bắp tay mỗi tuần để Forge biết bạn lên cơ hay lên mỡ.",
      metric: "waist",
      to: "/so-do",
      label: "Nhập số đo",
    };
  if (v.kind === "unclear")
    return {
      text: "Cân mỗi sáng trước khi ăn. Sau khoảng 3 tuần cân đều, Forge sẽ nói được bạn đang lên cơ hay lên mỡ.",
      metric: "weight",
    };
  if (v.kind === "not_gaining" || v.kind === "not_losing")
    return {
      text: "Cứ ăn đúng chỉ tiêu và cân đều mỗi sáng: Forge tự chỉnh calo ở lần kiểm tra tới.",
      metric: "weight",
    };
  return { text: "Giữ nguyên như tuần này.", metric: "keep" };
}

const kg = (x: number) => `${formatSigned(x)} kg`;

type Row = { metric: keyof typeof FIGURE; label: string; figure: string; note?: string };

/**
 * "Tuần của bạn" at the top of Tiến độ, as Fitness's summary card: the verdict first, then what it
 * rests on, one row each with its metric's glyph and the figure in its colour, then the one thing
 * to do next week.
 */
export function WeekSummary({
  verdict: v,
  check,
  rate,
  hidden,
}: {
  verdict: BodyVerdict;
  check: WeekCheck;
  rate: number;
  hidden: boolean;
}) {
  const navigate = useNavigate();
  const action = nextAction(v, check, rate);
  const rows = [
    v.weightChange !== null &&
      !hidden && {
        metric: "weight",
        label: "Cân nặng trung bình",
        figure: kg(v.weightChange),
        ...(v.expectedChange !== 0 && { note: `(mục tiêu khoảng ${kg(v.expectedChange)})` }),
      },
    v.waistChange !== null &&
      !hidden && { metric: "waist", label: "Vòng eo", figure: `${formatSigned(v.waistChange)} cm` },
    v.liftsUp.length > 0 && {
      metric: "training",
      label: "Sức nâng tăng",
      figure: v.liftsUp.join(", "),
    },
    v.liftsDown.length > 0 && {
      metric: "training",
      label: "Sức nâng giảm",
      figure: v.liftsDown.join(", "),
    },
  ].filter((x): x is Row => typeof x === "object");
  return (
    <Section id="tien-do-tuan-cua-ban" title="Tuần của bạn">
      <div className="mx-[var(--margin)] rounded-3xl bg-card p-4">
        <p className="t-title3 text-text">{HEADLINE[v.kind]}</p>
        {rows.length > 0 && (
          <>
            <p className="mt-3 t-foot text-text-2">4 tuần qua</p>
            <ul className="divide-y divide-separator">
              {rows.map((r) => (
                <li key={r.label} className="flex items-start gap-3 py-2.5">
                  <Glyph metric={r.metric} />
                  <span className="min-w-0 flex-1">
                    <span className="block t-sub text-text">{r.label}</span>{" "}
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      {/* Lift names are words, not a figure: they stay at reading size. */}
                      <span
                        className={`${FIGURE[r.metric]} ${r.metric === "training" ? "t-sub font-semibold" : "t-title3 num font-rounded"}`}
                      >
                        {r.figure}
                      </span>
                      {r.note && (
                        <>
                          {" "}
                          <span className="t-foot text-text-2">{r.note}</span>
                        </>
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-3 border-t border-separator pt-3">
          <p className="t-foot text-text-2">Việc nên làm tuần tới</p>
          <p className="mt-1.5 flex items-start gap-3 t-body text-text">
            <Glyph metric={action.metric} />
            <span className="min-w-0 flex-1">{action.text}</span>
          </p>
        </div>
        <p className="mt-3 t-foot text-text-2">
          Đây là ước đoán từ cân, thước dây và sức nâng, không phải đo mỡ cơ thể.
        </p>
      </div>
      {action.to && (
        <ActionRow
          className="mt-3"
          onClick={() =>
            void (action.to === "/so-do"
              ? navigate({ to: "/so-do" })
              : navigate({ to: "/cai-dat", hash: "muc-tieu" }))
          }
        >
          {action.label}
        </ActionRow>
      )}
    </Section>
  );
}
