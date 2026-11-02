import type { BodyVerdict, VerdictKind, WeekCheck } from "@forge/engine";
import { useNavigate } from "@tanstack/react-router";
import { formatSigned } from "../lib/numbers.ts";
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

type Action = { text: string; to?: "goal" | "/so-do"; label?: string };

/**
 * The one thing to do next week: the body's direction first (it says whether the plan works),
 * then the habit furthest off, then what is missing to judge. Never more than one.
 */
export function nextAction(v: BodyVerdict, c: WeekCheck, rate: number): Action {
  const goals = { to: "goal" as const, label: "Đổi mục tiêu" };
  if (v.kind === "fat_gain")
    return rate > 0.25
      ? { text: "Giảm tốc độ tăng cân xuống 0,25%/tuần để lên ít mỡ hơn.", ...goals }
      : {
          text: 'Cân đang lên chậm nhất rồi mà vẫn tăng mỡ: cân nhắc chọn "Thể trạng đẹp" (ăn ở mức giữ cân, tập như tăng cân).',
          ...goals,
        };
  if (v.kind === "muscle_risk")
    return { text: "Ăn đủ đạm mỗi ngày và giảm cân chậm lại để giữ cơ.", ...goals };
  if (c.sessions.mark === "low")
    return { text: `Tập đủ buổi: tuần qua mới tập ${c.sessions.done}/${c.sessions.planned} ngày.` };
  if (c.kcal.mark === "low" && c.kcal.avg !== null && c.kcal.target !== null)
    return {
      text: `Ăn đủ calo: tuần qua trung bình ${c.kcal.avg} / ${c.kcal.target} kcal mỗi ngày (hoặc bạn ghi thiếu món).`,
    };
  if (c.kcal.mark === "high" && c.kcal.avg !== null && c.kcal.target !== null)
    return {
      text: `Bớt ăn dư: tuần qua trung bình ${c.kcal.avg} / ${c.kcal.target} kcal mỗi ngày.`,
    };
  if (c.protein.mark === "low" && c.protein.avg !== null && c.protein.target !== null)
    return {
      text: `Ăn thêm đạm: tuần qua trung bình ${c.protein.avg} / ${c.protein.target} g mỗi ngày.`,
    };
  if (c.sleep.mark === "low" && c.sleep.avgMinutes !== null)
    return {
      text: `Ngủ đủ 7 tiếng: tuần qua trung bình ${hoursVi(c.sleep.avgMinutes)} mỗi đêm. Ngủ ít làm lên cơ chậm hơn.`,
    };
  if (v.kind === "gain_unknown" || (v.waistChange === null && v.kind !== "unclear"))
    return {
      text: "Đo vòng eo và bắp tay mỗi tuần để Forge biết bạn lên cơ hay lên mỡ.",
      to: "/so-do",
      label: "Nhập số đo",
    };
  if (v.kind === "unclear")
    return {
      text: "Cân mỗi sáng trước khi ăn. Sau khoảng 3 tuần cân đều, Forge sẽ nói được bạn đang lên cơ hay lên mỡ.",
    };
  if (v.kind === "not_gaining" || v.kind === "not_losing")
    return {
      text: "Cứ ăn đúng chỉ tiêu và cân đều mỗi sáng: Forge tự chỉnh calo ở lần kiểm tra tới.",
    };
  return { text: "Giữ nguyên như tuần này." };
}

const kg = (x: number) => `${formatSigned(x)} kg`;

/**
 * "Tuần của bạn" at the top of Tiến độ: where the body is going (from weight, waist, girths and
 * strength), what that rests on, and the one thing to do next week.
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
  const basis = [
    v.weightChange !== null &&
      !hidden &&
      `Cân nặng trung bình ${kg(v.weightChange)}${v.expectedChange !== 0 ? ` (mục tiêu khoảng ${kg(v.expectedChange)})` : ""}.`,
    v.waistChange !== null && !hidden && `Vòng eo ${formatSigned(v.waistChange)} cm.`,
    v.liftsUp.length > 0 && `Sức nâng tăng: ${v.liftsUp.join(", ")}.`,
    v.liftsDown.length > 0 && `Sức nâng giảm: ${v.liftsDown.join(", ")}.`,
  ].filter((x): x is string => typeof x === "string");
  return (
    <Section id="tien-do-tuan-cua-ban" title="Tuần của bạn">
      <div className="mx-[var(--margin)] space-y-2 rounded-3xl bg-card p-4">
        <p className="t-head text-text">{HEADLINE[v.kind]}</p>
        {basis.length > 0 && (
          <ul className="space-y-1 t-sub text-text-2">
            <li className="t-foot">4 tuần qua:</li>
            {basis.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <div className="border-t border-separator pt-2">
          <p className="t-foot text-text-2">Việc nên làm tuần tới</p>
          <p className="t-body text-text">{action.text}</p>
        </div>
        <p className="t-foot text-text-2">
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
