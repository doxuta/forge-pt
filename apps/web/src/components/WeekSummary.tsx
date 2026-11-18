import { EXERCISES } from "@forge/content";
import { type BodyVerdict, CHECKIN, type VerdictKind, type WeekCheck } from "@forge/engine";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { exName, locale, t } from "../lib/i18n.ts";
import { formatSigned, numberVi } from "../lib/numbers.ts";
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
import { ActionRow, MoreRow, Section } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

const HEADLINE: Record<VerdictKind, string> = {
  unclear: "Cần thêm vài tuần cân để Forge đánh giá.",
  lean_gain: "Đang lên cơ đúng hướng.",
  mixed_gain: "Đang lên cả cơ lẫn mỡ.",
  fat_gain: "Đang lên cân nhưng phần lớn là mỡ.",
  gain_unknown: "Đang lên cân, chưa thấy sức nâng hay số đo cơ tăng.",
  held: "Chỉ tiêu đang ở mức ăn đủ giữ cân, nên Forge chưa xét cân lên hay xuống.",
  not_gaining: "Cân chưa lên.",
  fat_loss: "Đang giảm mỡ mà vẫn giữ được sức.",
  muscle_risk: "Đang giảm cân nhưng sức nâng cũng giảm: có thể đang mất cơ.",
  not_losing: "Cân chưa giảm.",
  // Says nothing of the waist: it may not be measured again, or may rise at a healthy level.
  recomp_on_track: "Cơ đang lên: đúng hướng.",
  recomp_fat: "Vòng eo đang tăng.",
  recomp_slow: "Chưa thấy thay đổi rõ.",
};

/**
 * The verdict's headline. Short of the goal's threshold but already moving its way, "not yet"
 * would contradict the figure right under it (and Cân nặng's weekly rate): say it moves a little.
 * Held for the screening (pregnant or breastfeeding) there is no target at all, maintenance or
 * other (NASEM 2023, NO_KCAL_TARGET).
 */
export function headline(v: BodyVerdict, check?: Pick<WeekCheck, "checkinStatus">): string {
  if (v.kind === "held" && check?.checkinStatus === "paused_screening")
    return "Khi bạn mang thai hoặc cho con bú, Forge không đặt chỉ tiêu calo, nên chưa xét cân lên hay xuống.";
  const dw = v.weightChange ?? 0;
  if (v.kind === "not_gaining" && dw > 0) return "Cân mới lên một chút.";
  if (v.kind === "not_losing" && dw < 0) return "Cân mới giảm một chút.";
  return HEADLINE[v.kind];
}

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
// A row's figure. One coloured figure a card: the weight's change, the card's main number, in the
// body hue's AA shade. The waist and the lifts' names are in the label colour (bold blue names read
// as links); every row keeps its metric's glyph in its hue.
const FIGURE = {
  weight: "text-body-text",
  waist: "text-text",
  training: "text-text",
} as const;

function Glyph({ metric }: { metric: Metric }) {
  const [Icon, colour] = GLYPH[metric];
  return (
    <span aria-hidden="true" className={`mt-0.5 shrink-0 ${colour}`}>
      <Icon className="size-[17px]" />
    </span>
  );
}

/** The weight's four-week change a body can show from water alone, kg. A Forge choice. */
const WATER_KG = 0.3;

/**
 * The one thing to do next week: the body's direction first (it says whether the plan works),
 * then the habit furthest off, then what is missing to judge. Never more than one.
 */
export function nextAction(v: BodyVerdict, c: WeekCheck, rate: number): Action {
  const goals = { to: "goal" as const, label: t("Đổi mục tiêu") };
  // A kidney user over the ceiling comes first: health before any body goal.
  if (c.protein.ceiling && c.protein.mark === "high" && c.protein.avg !== null)
    return {
      text: t(
        "Đạm tuần qua vượt mức tối đa, trung bình {avg} / {target} g mỗi ngày: bớt thịt, cá, trứng hoặc whey, và hỏi bác sĩ mức hợp với bạn.",
        { avg: numberVi(c.protein.avg), target: numberVi(c.protein.target ?? 0) },
      ),
      metric: "protein",
    };
  // Both only once the fat is above its healthy level (bodyVerdict): the reason to slow down.
  if (v.kind === "fat_gain" || v.kind === "mixed_gain")
    return rate > 0.25
      ? {
          text: t(
            "Mỡ bụng đã trên mức khỏe (eo/chiều cao từ 0,5): hạ tốc độ tăng cân xuống 0,25%/tuần.",
          ),
          metric: "weight",
          ...goals,
        }
      : {
          text: t(
            "Mỡ bụng đã trên mức khỏe (eo/chiều cao từ 0,5) dù đã tăng cân ở mức chậm nhất: thử chọn “{goal}” (ăn mức giữ cân, tập như khi tăng cân).",
            { goal: t("Thể trạng đẹp") },
          ),
          metric: "weight",
          ...goals,
        };
  if (v.kind === "muscle_risk")
    return {
      ...(c.protein.ceiling
        ? { text: t("Tiếp tục tập đều và giảm cân chậm lại để giữ cơ."), metric: "weight" as const }
        : {
            text: t("Ăn đủ đạm mỗi ngày và giảm cân chậm lại để giữ cơ."),
            metric: "protein" as const,
          }),
      ...goals,
    };
  if (c.sessions.mark === "low")
    return {
      text: t("Tập đủ buổi: tuần qua mới tập {done}/{planned} buổi.", {
        done: c.sessions.done,
        planned: c.sessions.planned,
      }),
      metric: "training",
    };
  // Logs run low, so a low log says "eat more" only when the scale agrees (body-analysis spec
  // 5.7): the weight is read and short of the goal's plan by more than water. Unknown weight, a
  // rising waist, or a week Forge just cut the target never say it.
  const scaleSaysShort =
    v.weightChange !== null &&
    v.weightChange < v.expectedChange - WATER_KG &&
    v.kind !== "recomp_fat";
  const justCut = c.targetChange && c.targetChange.toKcal < c.targetChange.fromKcal;
  if (
    c.kcal.mark === "low" &&
    scaleSaysShort &&
    !justCut &&
    c.kcal.avg !== null &&
    c.kcal.target !== null
  )
    return {
      text: t(
        "Ăn đủ calo: tuần qua trung bình {avg} / {target} kcal mỗi ngày (hoặc bạn ghi thiếu món).",
        { avg: numberVi(c.kcal.avg), target: numberVi(c.kcal.target) },
      ),
      metric: "kcal",
    };
  // A gainer (expectedChange > 0: only the gain goal has one) still short of the expected gain is
  // never told to eat less: the logs likely miss food, or the body needs more than planned.
  const gainBehind =
    v.expectedChange > 0 && (v.weightChange === null || v.weightChange < v.expectedChange);
  if (c.kcal.mark === "high" && !gainBehind && c.kcal.avg !== null && c.kcal.target !== null)
    return {
      text: t("Bớt ăn dư: tuần qua trung bình {avg} / {target} kcal mỗi ngày.", {
        avg: numberVi(c.kcal.avg),
        target: numberVi(c.kcal.target),
      }),
      metric: "kcal",
    };
  if (c.protein.mark === "low" && c.protein.avg !== null && c.protein.target !== null)
    return {
      text: t("Ăn thêm đạm: tuần qua trung bình {avg} / {target} g mỗi ngày.", {
        avg: numberVi(c.protein.avg),
        target: numberVi(c.protein.target),
      }),
      metric: "protein",
    };
  if (c.sleep.mark === "low" && c.sleep.avgMinutes !== null)
    return {
      text: t("Ngủ đủ 7 tiếng: tuần qua trung bình {hours} mỗi đêm. Ngủ ít làm lên cơ chậm hơn.", {
        hours: hoursVi(c.sleep.avgMinutes),
      }),
      metric: "sleep",
    };
  // The calorie check-in is waiting for weigh-ins: that comes before the tape. Count-free: the user
  // may have weighed every day and had the days marked sick or away, or the numbers left out.
  if (c.checkinStatus === "few_weighins" || c.checkinStatus === "too_little_data")
    return {
      text: t(
        "Forge cần ít nhất {n} lần cân dùng được mỗi tuần để chỉnh calo (không tính ngày khác thường hay số khác xa chưa xác nhận).",
        {
          n: CHECKIN.minLast7,
        },
      ),
      metric: "weight",
    };
  // A waist measured again needs no tape here, whatever the verdict.
  if (v.waistChange === null && v.kind !== "unclear")
    return {
      text: t("Đo vòng eo và bắp tay mỗi tuần để Forge biết bạn lên cơ hay lên mỡ."),
      metric: "waist",
      to: "/so-do",
      label: t("Nhập số đo"),
    };
  if (v.kind === "unclear")
    return {
      text: t(
        "Cân mỗi ngày sau khi dậy, trước khi ăn. Cân đều vài tuần là Forge biết bạn đang lên cơ hay lên mỡ.",
      ),
      metric: "weight",
    };
  // This Monday moved the target against the goal (a gainer's down, a cutter's up): the recent
  // weigh-ins run ahead of the chosen pace while the 4-week average still trails it. Forge keeps
  // the pace from here and never makes up lost weeks, so promising another review would mislead.
  const moved = c.targetChange;
  if (
    moved &&
    c.checkinStatus === "adjusted" &&
    ((v.kind === "not_gaining" && moved.toKcal < moved.fromKcal) ||
      (v.kind === "not_losing" && moved.toKcal > moved.fromKcal))
  )
    return {
      text: t(
        "Forge vừa chỉnh calo về {kcal} kcal theo các lần cân gần đây, để giữ đúng tốc độ đã chọn. Cứ ăn đúng chỉ tiêu mới và cân đều sau khi dậy.",
        { kcal: numberVi(moved.toKcal) },
      ),
      metric: "kcal",
    };
  if (v.kind === "not_gaining" || v.kind === "not_losing")
    return {
      // Monday is promised only when next Monday's check-in can move the target the goal's way:
      // a hold or the health questions keep it where it is, and at the band's edge (recheck) it
      // can only go up, which a gainer short of the plan needs and a cutter does not.
      text:
        c.checkinStatus === "adjusted" ||
        c.checkinStatus === "on_track" ||
        (c.checkinStatus === "recheck" && v.kind === "not_gaining")
          ? t("Cứ ăn đúng chỉ tiêu và cân đều sau khi dậy, thứ Hai tới Forge sẽ xem lại calo.")
          : t("Cứ ăn đúng chỉ tiêu và cân đều sau khi dậy."),
      metric: "weight",
    };
  return { text: t("Giữ nguyên như tuần này."), metric: "keep" };
}

const kg = (x: number) => `${formatSigned(x)} kg`;
/** A lift's name as the verdict lists it (Vietnamese), in the current language when the catalog has it. */
const liftName = (vi: string) => {
  const ex = EXERCISES.find((e) => e.nameVi === vi);
  return exName(ex && { nameVi: vi, nameEn: ex.nameEn }, vi);
};

/** `words`: the figure is a phrase, not a number, at reading size in the secondary colour. */
type Row = {
  metric: keyof typeof FIGURE;
  label: string;
  figure: string;
  note?: string;
  words?: boolean;
};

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
  const [why, setWhy] = useState(false);
  const action = nextAction(v, check, rate);
  const names = (list: string[]) => new Intl.ListFormat(locale()).format(list.map(liftName));
  const rows = [
    v.weightChange !== null &&
      !hidden && {
        metric: "weight",
        label: t("Cân nặng so với 4 tuần trước"),
        figure: kg(v.weightChange),
        ...(v.expectedChange !== 0 && {
          note: t("(mục tiêu khoảng {kg})", { kg: kg(v.expectedChange) }),
        }),
      },
    v.waistChange !== null &&
      !hidden && {
        metric: "waist",
        label: t("Vòng eo"),
        figure: `${formatSigned(v.waistChange)} cm`,
      },
    // A waist not measured again is said so, never left to read as steady.
    v.waistChange === null &&
      v.kind !== "unclear" && {
        metric: "waist",
        label: t("Vòng eo"),
        figure: t("chưa đo lại"),
        words: true,
      },
    v.liftsUp.length > 0 && {
      metric: "training",
      label: t("Sức nâng tăng"),
      figure: names(v.liftsUp),
    },
    v.liftsDown.length > 0 && {
      metric: "training",
      label: t("Sức nâng giảm"),
      figure: names(v.liftsDown),
    },
  ].filter((x): x is Row => typeof x === "object");
  return (
    <Section id="tien-do-tuan-cua-ban" title={t("Tuần của bạn")}>
      <div className="mx-[var(--margin)] rounded-3xl bg-card p-4">
        <p className="t-title3 text-text">{t(headline(v, check))}</p>
        {rows.length > 0 && (
          <>
            <p className="mt-3 t-foot text-text-2">{t("4 tuần qua")}</p>
            <ul className="divide-y divide-separator">
              {rows.map((r) => (
                <li key={r.label} className="flex items-start gap-3 py-2.5">
                  <Glyph metric={r.metric} />
                  <span className="min-w-0 flex-1">
                    <span className="block t-sub text-text">{r.label}</span>{" "}
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      {/* Lift names and words are not a figure: they stay at reading size. */}
                      <span
                        className={
                          r.words
                            ? "t-sub text-text-2"
                            : `${FIGURE[r.metric]} ${r.metric === "training" ? "t-sub font-semibold" : "t-title3 num font-rounded"}`
                        }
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
          <p className="t-foot text-text-2">{t("Việc nên làm tuần tới")}</p>
          <p className="mt-1.5 flex items-start gap-3 t-body text-text">
            <Glyph metric={action.metric} />
            <span className="min-w-0 flex-1">{action.text}</span>
          </p>
        </div>
        <MoreRow padded onClick={() => setWhy(true)}>
          {t("Cách Forge đoán lên cơ hay lên mỡ")}
        </MoreRow>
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
      {why && <WhySheet reasons={[]} topics={["edu.body.verdict"]} onClose={() => setWhy(false)} />}
    </Section>
  );
}
