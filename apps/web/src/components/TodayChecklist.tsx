import { localDate } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { foodTodayQueryOptions } from "../data/food.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { CheckCircleFillIcon, CircleIcon } from "./icons.tsx";
import { hoursVi } from "./SleepSheet.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { todaySessionsQueryOptions } from "./TodayDone.tsx";
import { Section } from "./ui.tsx";

type Item = { label: string; detail?: string; state: "done" | "todo" | "rest" };

/** Protein counts as reached from this share of the target, as Tiến độ's "đủ". */
const ENOUGH = 0.9;

/**
 * "Việc hôm nay": the day's few things in one list, each ticked as it is done — the morning
 * weigh-in, last night's sleep, the session (or rest, or a sick day), protein and calories against
 * today's targets. It reads the queries Hôm nay already holds and never fetches the targets itself.
 */
export function TodayChecklist() {
  const [hidden] = useHiddenNumbers();
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  const stats = useQuery(statsQueryOptions).data ?? savedStats();
  const food = useQuery(foodTodayQueryOptions).data;
  const sessions = useQuery(todaySessionsQueryOptions).data ?? [];
  if (!targets || targets.day !== localDate(new Date())) return null;

  const sick = targets.dayFlag === "sick";
  // A session finished today, not one only started: the habit state counts a session in progress
  // (one opened by mistake at 00:50 with no set read "đã xong").
  const trained = sessions.some((x) => x.status === "done");
  const training = !trained && stats?.habit?.trainedToday === true;
  const kcalTarget = targets.targetKcal + (targets.sportKcal ?? 0);
  const kcal = food?.totals.kcal ?? 0;
  const protein = Math.round(food?.totals.proteinG ?? 0);
  const proteinTarget = targets.macros.proteinG;
  const left = (n: number, unit: string) => (hidden ? undefined : `còn ${numberVi(n)} ${unit}`);

  const items: Item[] = [
    {
      label: "Cân buổi sáng",
      detail: targets.weighIn && !hidden ? `${numberVi(targets.weighIn.kg)} kg` : undefined,
      state: targets.weighIn ? "done" : "todo",
    },
    {
      label: "Ghi giấc ngủ đêm qua",
      detail: targets.sleepMinutes != null ? `ngủ ${hoursVi(targets.sleepMinutes)}` : undefined,
      state: targets.sleepMinutes != null ? "done" : "todo",
    },
    sick
      ? { label: "Nghỉ ngơi vì ốm", detail: "không cần tập", state: "rest" }
      : trained
        ? { label: "Tập", detail: "đã xong", state: "done" }
        : training
          ? { label: "Tập", detail: "đang tập dở", state: "todo" }
          : stats?.habit?.expectedToday
            ? { label: "Tập hôm nay", detail: "để giữ nhịp tuần này", state: "todo" }
            : { label: "Tập", detail: "hôm nay nghỉ cũng được", state: "rest" },
    {
      label: "Ăn đủ đạm",
      detail: protein >= proteinTarget * ENOUGH ? undefined : left(proteinTarget - protein, "g"),
      state: protein >= proteinTarget * ENOUGH ? "done" : "todo",
    },
    {
      label: "Ăn đủ calo",
      detail: kcal >= kcalTarget * ENOUGH ? undefined : left(kcalTarget - kcal, "kcal"),
      state: kcal >= kcalTarget * ENOUGH ? "done" : "todo",
    },
  ];
  const count = items.filter((i) => i.state === "done").length;
  const total = items.filter((i) => i.state !== "rest").length;

  return (
    <Section
      id="viec-hom-nay"
      title="Việc hôm nay"
      action={<span className="t-sub text-text-2">{`${count}/${total} xong`}</span>}
    >
      <ul className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
        {items.map((item) => (
          <li
            key={item.label}
            className="flex min-h-11 items-center gap-3 px-4 py-2 [&+&]:border-t [&+&]:border-separator"
          >
            {item.state === "done" ? (
              <CheckCircleFillIcon aria-hidden className="size-5 shrink-0 text-tint" />
            ) : (
              <CircleIcon aria-hidden className="size-5 shrink-0 text-text-3" />
            )}
            <span className="min-w-0 flex-1 t-body text-text">
              <span className="sr-only">
                {item.state === "done" ? "Xong: " : item.state === "rest" ? "" : "Chưa: "}
              </span>
              {item.label}
            </span>
            {item.detail && <span className="t-sub text-text-2">{item.detail}</span>}
          </li>
        ))}
      </ul>
    </Section>
  );
}
