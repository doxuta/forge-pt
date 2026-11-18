import {
  foodTime,
  localDate,
  PROTEIN_OK,
  REMINDERS,
  SHORT_SLEEP_MINUTES,
  SLEEP_OK_MINUTES,
} from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { Button } from "konsta/react";
import { useFoodNow } from "../data/food.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { localWeighInsQueryOptions } from "../data/weighIn.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
import {
  BandaidsIcon,
  CheckCircleFillIcon,
  CircleIcon,
  DumbbellIcon,
  FlameIcon,
  MealIcon,
  MoonIcon,
  ScaleIcon,
} from "./icons.tsx";
import { nextSessionQueryOptions } from "./NextSessionCard.tsx";
import { hoursVi } from "./SleepSheet.tsx";
import {
  KIDNEY_PROTEIN_G_PER_KG,
  noKcalTarget,
  savedTargets,
  targetsQueryOptions,
} from "./TargetCard.tsx";
import { todaySessionsQueryOptions } from "./TodayDone.tsx";
import { Section } from "./ui.tsx";

type Kind = "weigh" | "sleep" | "train" | "sick" | "protein" | "kcal";
type Item = { kind: Kind; label: string; detail?: string; state: "done" | "todo" | "rest" };

// Literal class names, so Tailwind finds them: each row's glyph in its metric's own colour, the same
// on every screen (the colour standard in styles.css).
const GLYPH: Record<Kind, [Icon: typeof ScaleIcon, colour: string]> = {
  weigh: [ScaleIcon, "text-body"],
  sleep: [MoonIcon, "text-sleep"],
  train: [DumbbellIcon, "text-training"],
  sick: [BandaidsIcon, "text-text-2"],
  protein: [MealIcon, "text-protein"],
  kcal: [FlameIcon, "text-nutrition"],
};

/** Protein and kcal count as reached from this share of the target, as Tiến độ's and the rings' "đủ". */
const ENOUGH = PROTEIN_OK;

/** What the day's ticks below add up to, read from the same values. */
export type DayState = {
  sick: boolean;
  /** A session finished today. */
  trained: boolean;
  /** A session started today and not finished. */
  training: boolean;
  /** The plan asks for a session today. */
  expected: boolean;
  sleepMinutes: number | null;
  /** The session card offers "Tập nhẹ hơn" today (not in a break ramp, a deload or offline). */
  easyOffered: boolean;
  /** Kidney disease: protein is a ceiling, not a goal, so nothing asks for more. */
  proteinCeiling: boolean;
  /** A food line logged today. Without one nothing is known of what was eaten (not "ate nothing"). */
  foodLogged: boolean;
  /** Grams of protein still to eat; null once enough, with nothing logged, and under a ceiling. */
  proteinLeft: number | null;
  /** Kcal still to eat; null once enough or with nothing logged. */
  kcalLeft: number | null;
  /** Things not ticked yet, rest rows aside. */
  todo: number;
  /** Ẩn số: no figure about food or the body. */
  hidden: boolean;
};

/**
 * The one thing to do now, of those still open: what the card's button offers, so the next step
 * is one tap wherever he is in his day. A session left open first; the weigh-in while nothing is
 * eaten yet (its own moment, after waking); last night's sleep while he remembers it; the session
 * from an hour before his usual time; then the food; then whatever is left. Null with nothing open.
 */
export function nextThing(x: {
  todo: readonly Kind[];
  /** A session started today and not finished. */
  training: boolean;
  /** A food line is logged on the day shown. */
  ate: boolean;
  /** Now and his usual training time, "HH:MM" in Vietnam. */
  now: string;
  trainAt: string;
}): Kind | null {
  const open = (k: Kind) => x.todo.includes(k);
  const [h = 0, m = 0] = x.trainAt.split(":").map(Number);
  const soon = `${String(Math.max(0, h - 1)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  if (open("train") && x.training) return "train";
  if (open("weigh") && !x.ate) return "weigh";
  if (open("sleep")) return "sleep";
  if (open("train") && x.now >= soon) return "train";
  return (["kcal", "protein", "train", "weigh"] as const).find(open) ?? null;
}

/**
 * The line over the list: what the day's things add up to and what matters next, joining one to
 * another (last night's sleep to today's session, the session to the protein still to eat), as
 * Oura and WHOOP open their day. Never a score, never "over"; a sick day asks for nothing.
 */
export function todayHeadline(d: DayState): string {
  if (d.sick)
    return d.trained
      ? t("Đã tập xong. Giờ nghỉ cho khoẻ, ăn đủ và ngủ sớm.")
      : t("Hôm nay nghỉ cho khoẻ. Chỉ cần ăn đủ và ngủ sớm.");
  if (d.todo === 0) return t("Xong hết việc hôm nay. Ngủ đủ 7 tiếng để mai cơ thể hồi phục.");
  if (d.training) return t("Buổi tập đang dở. Vào tiếp khi bạn sẵn sàng.");
  if (d.trained) {
    // Nothing logged says nothing of food: neither "còn … g" nor "ăn đủ".
    if (!d.foodLogged) return t("Đã tập xong. Đêm nay ngủ sớm để cơ phục hồi.");
    if (d.proteinLeft !== null)
      return d.hidden
        ? t("Đã tập xong. Ăn đủ đạm hôm nay để cơ phục hồi.")
        : t("Đã tập xong. Còn {n} g đạm để cơ phục hồi.", { n: numberVi(d.proteinLeft) });
    if (d.kcalLeft !== null) {
      // One key per sentence shape: under a ceiling there is no "đủ đạm" to report.
      if (d.hidden)
        return d.proteinCeiling
          ? t("Đã tập xong. Ăn đủ calo để có sức cho buổi sau.")
          : t("Đã tập xong, đủ đạm. Ăn đủ calo để có sức cho buổi sau.");
      const n = numberVi(d.kcalLeft);
      return d.proteinCeiling
        ? t("Đã tập xong. Còn {n} kcal để có sức cho buổi sau.", { n })
        : t("Đã tập xong, đủ đạm. Còn {n} kcal để có sức cho buổi sau.", { n });
    }
    return t("Đã tập xong và ăn đủ. Còn {n} việc nữa là trọn ngày.", { n: d.todo });
  }
  if (d.expected) {
    const m = d.sleepMinutes;
    if (m === null)
      return t("Hôm nay có buổi tập. Ghi giấc ngủ đêm qua để Forge biết bạn đủ sức chưa.");
    const hours = hoursVi(m);
    // Only while the session card below really offers "Tập nhẹ hơn".
    if (m < SHORT_SLEEP_MINUTES && d.easyOffered)
      return t("Đêm qua bạn ngủ {hours}. Buổi hôm nay có bản nhẹ hơn nếu thấy mệt.", { hours });
    if (m >= SLEEP_OK_MINUTES)
      return t("Đêm qua bạn ngủ {hours}, đủ sức cho buổi tập hôm nay.", { hours });
    return t("Đêm qua bạn ngủ {hours}. Hôm nay tập theo kế hoạch.", { hours });
  }
  if (d.proteinLeft !== null)
    return d.hidden
      ? t("Hôm nay nghỉ tập. Ăn đủ đạm để cơ phục hồi sau các buổi trước.")
      : t("Hôm nay nghỉ tập. Còn {n} g đạm để cơ phục hồi sau các buổi trước.", {
          n: numberVi(d.proteinLeft),
        });
  return t("Hôm nay nghỉ tập. Ngày nghỉ là lúc cơ phục hồi và lớn lên.");
}

/** A row of the list as layout: a glyph, the words, the detail and the tick. */
const ROW = "flex min-h-11 items-center gap-3 px-4 py-2";

/**
 * "Việc hôm nay": the day's few things in one list, each ticked as it is done — the weigh-in
 * after waking, last night's sleep, the session (or rest, or a sick day), protein and calories against
 * today's targets. A thing still to do is a button that opens what it asks for (`onOpen`); done and
 * rest rows stay plain. It reads the queries Hôm nay already holds and never fetches the targets.
 * In the small hours the two food rows are the day being lived's (useFoodNow): its dishes, its
 * targets, its "ăn đủ" mark. Weigh-in, sleep and session stay on the calendar day they are stored by.
 */
export function TodayChecklist({ onOpen }: { onOpen: (kind: Kind) => void }) {
  const [hidden] = useHiddenNumbers();
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  const stats = useQuery(statsQueryOptions).data ?? savedStats();
  const foodNow = useFoodNow(targets);
  const food = foodNow.data;
  const sessions = useQuery(todaySessionsQueryOptions).data ?? [];
  const easyOffered = !!useQuery({ ...nextSessionQueryOptions, enabled: false }).data?.readiness;
  const kept = useQuery(localWeighInsQueryOptions).data?.waiting;
  const profile = useQuery({ ...profileQueryOptions, enabled: false }).data?.profile;
  if (!targets || targets.day !== localDate(new Date())) return null;

  // Weighed this morning with no connection: done, though the number still waits on this phone
  // (it is also the newer one when the server already holds a weight for today).
  const weighed = (kept?.day === targets.day ? kept : null) ?? targets.weighIn;
  const sick = targets.dayFlag === "sick";
  // Kidney disease: protein is a ceiling (as on Chỉ tiêu hôm nay), so no row or line asks for more.
  const kidney = targets.macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG;
  // A session finished today, not one only started: the habit state counts a session in progress
  // (one opened by mistake at 00:50 with no set read "đã xong").
  const trained = sessions.some((x) => x.status === "done");
  const training = !trained && stats?.habit?.trainedToday === true;
  const kcalTarget = foodNow.targets?.targetKcal ?? targets.targetKcal + (targets.sportKcal ?? 0);
  // Pregnant or breastfeeding: no kcal target (NO_KCAL_TARGET), so no row or line counts toward one.
  const noKcal = noKcalTarget(targets);
  const kcal = food?.totals.kcal ?? 0;
  const protein = Math.round(food?.totals.proteinG ?? 0);
  const proteinTarget = foodNow.targets?.proteinG ?? targets.macros.proteinG;
  // No food line today is "not logged", never "ate nothing" (as FoodDay on Tiến độ): the two food
  // rows give no figure and the line over the list speaks of training and sleep only.
  const foodLogged = (food?.items.length ?? 0) > 0;
  // "Ăn đủ, ngủ đủ" marked (Hỏi Forge): done, in his word, with no figure. Sleep is today's; the
  // food mark is the food day's, which before 04:00 is the day being lived.
  const weighOnly = targets.logFood === false;
  const marked = targets.dayMarks?.find((m) => m.day === targets.day);
  const ateMarked = !!targets.dayMarks?.find((m) => m.day === foodNow.day)?.food && !foodLogged;
  const left = (n: number, unit: "g" | "kcal") =>
    hidden
      ? undefined
      : unit === "g"
        ? t("còn {n} g", { n: numberVi(n) })
        : t("còn {n} kcal", { n: numberVi(n) });

  const items: Item[] = [
    {
      kind: "weigh",
      label: t("Cân sau khi dậy"),
      detail: weighed && !hidden ? `${numberVi(weighed.kg)} kg` : undefined,
      // A marked day's weigh-in is left out, and no reminder asks for it: a number is still welcome.
      ...(weighed
        ? { state: "done" as const }
        : targets.dayFlag
          ? { state: "rest" as const, detail: t("hôm nay không cần") }
          : { state: "todo" as const }),
    },
    {
      kind: "sleep",
      label: t("Ghi giấc ngủ đêm qua"),
      detail:
        targets.sleepMinutes != null
          ? t("ngủ {hours}", { hours: hoursVi(targets.sleepMinutes) })
          : marked?.sleep
            ? t("đã đánh dấu ngủ đủ")
            : undefined,
      state: targets.sleepMinutes != null || marked?.sleep ? "done" : "todo",
    },
    // A session finished before the day was marked stays done: the sick day asks for nothing more.
    trained
      ? { kind: "train", label: t("Tập"), detail: t("đã xong"), state: "done" }
      : sick
        ? { kind: "sick", label: t("Nghỉ ngơi vì ốm"), detail: t("không cần tập"), state: "rest" }
        : training
          ? { kind: "train", label: t("Tập"), detail: t("đang tập dở"), state: "todo" }
          : stats?.habit?.expectedToday
            ? {
                kind: "train",
                label: t("Tập hôm nay"),
                detail: t("để giữ nhịp tuần này"),
                state: "todo",
              }
            : {
                kind: "train",
                label: t("Tập"),
                detail: t("hôm nay nghỉ cũng được"),
                state: "rest",
              },
    // "Chỉ cần cân": no food row asks for anything.
    ...(kidney || weighOnly
      ? []
      : [
          {
            kind: "protein",
            label: t("Ăn đủ đạm"),
            detail: ateMarked
              ? t("đã đánh dấu ăn đủ")
              : !foodLogged
                ? t("chưa ghi")
                : protein >= proteinTarget * ENOUGH
                  ? undefined
                  : left(proteinTarget - protein, "g"),
            state: ateMarked || (foodLogged && protein >= proteinTarget * ENOUGH) ? "done" : "todo",
          } satisfies Item,
        ]),
    ...(noKcal || weighOnly
      ? []
      : [
          {
            kind: "kcal",
            label: t("Ăn đủ calo"),
            detail: ateMarked
              ? t("đã đánh dấu ăn đủ")
              : !foodLogged
                ? t("chưa ghi")
                : kcal >= kcalTarget * ENOUGH
                  ? undefined
                  : left(kcalTarget - kcal, "kcal"),
            state: ateMarked || (foodLogged && kcal >= kcalTarget * ENOUGH) ? "done" : "todo",
          } satisfies Item,
        ]),
  ];
  const count = items.filter((i) => i.state === "done").length;
  const total = items.filter((i) => i.state !== "rest").length;
  const headline = todayHeadline({
    sick,
    trained,
    training,
    expected: stats?.habit?.expectedToday === true,
    sleepMinutes: targets.sleepMinutes,
    easyOffered,
    proteinCeiling: kidney,
    // "Chỉ cần cân": the line speaks of training and sleep only, as with nothing logged.
    foodLogged: foodLogged && !weighOnly,
    proteinLeft:
      !foodLogged || weighOnly || kidney || protein >= proteinTarget * ENOUGH
        ? null
        : proteinTarget - protein,
    kcalLeft:
      !foodLogged || weighOnly || noKcal || kcal >= kcalTarget * ENOUGH ? null : kcalTarget - kcal,
    todo: total - count,
    hidden,
  });

  const next = nextThing({
    todo: items.filter((i) => i.state === "todo").map((i) => i.kind),
    training,
    ate: foodLogged,
    now: foodTime(new Date()),
    trainAt: profile?.preferredTime ?? REMINDERS.trainingDefault,
  });
  const nextLabel =
    next === "weigh"
      ? t("Nhập cân nặng")
      : next === "sleep"
        ? t("Ghi giấc ngủ")
        : next === "train"
          ? training
            ? t("Tập tiếp")
            : t("Vào buổi tập")
          : foodLogged
            ? t("Ghi thêm món")
            : t("Ghi bữa ăn");

  return (
    <Section
      id="viec-hom-nay"
      title={t("Việc cần làm")}
      action={
        <span className="t-sub text-text-2">{t("{count}/{total} xong", { count, total })}</span>
      }
    >
      <div className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
        <p className="px-4 pt-3.5 pb-3 t-head">{headline}</p>
        <ul className="border-t border-separator">
          {items.map((item) => {
            const [Glyph, colour] = GLYPH[item.kind];
            const todo = item.state === "todo";
            const row = (
              <>
                <Glyph className={`size-[22px] shrink-0 ${colour}`} />
                <span className="min-w-0 flex-1 t-body text-text">
                  <span className="sr-only">
                    {item.state === "done" ? t("Xong: ") : item.state === "rest" ? "" : t("Chưa: ")}
                  </span>
                  {item.label}
                </span>
                {item.detail && <span className="t-sub text-text-2">{item.detail}</span>}
                {item.state === "done" ? (
                  <CheckCircleFillIcon aria-hidden className="size-5 shrink-0 text-tint" />
                ) : todo ? (
                  <CircleIcon aria-hidden className="size-5 shrink-0 text-text-3" />
                ) : (
                  <span aria-hidden="true" className="size-5 shrink-0" />
                )}
              </>
            );
            return (
              <li
                key={item.label}
                className={`[&+&]:border-t [&+&]:border-separator ${todo ? "" : ROW}`}
              >
                {todo ? (
                  <button
                    type="button"
                    className={`${ROW} w-full text-left active:bg-fill-4`}
                    onClick={() => onOpen(item.kind)}
                  >
                    {row}
                  </button>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ul>
        {next && (
          // The list's own next step as its one button: no extra card to read (round 3).
          <div className="border-t border-separator p-3">
            <Button large rounded type="button" onClick={() => onOpen(next)}>
              {nextLabel}
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}
