import {
  FOOD_LATE,
  foodSuggestTime,
  localDate,
  type RecentFood,
  suggestFoods,
} from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { atTime, foodRecentQueryOptions, useFoodLog, useFoodNow } from "../../data/food.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import {
  KIDNEY_PROTEIN_G_PER_KG,
  noKcalTarget,
  savedTargets,
  targetsQueryOptions,
} from "../TargetCard.tsx";
import { dayInSentence } from "./fields.tsx";
import { addedText, type UndoNote } from "./UndoToast.tsx";

/**
 * "Món quen vừa với phần còn lại": from the evening on, up to three of his own usual dishes that
 * best close what is left of today's calories and protein (engine suggestFoods), each logged in
 * one tap with Hoàn tác, as a Món quen chip in the meal sheet. Nothing without a calorie target
 * (pregnant or breastfeeding), with little left, or when no usual dish fits; protein is not
 * counted while it is a ceiling (kidney disease), so nothing here ever asks for more of it.
 * In the small hours the day still being lived is the one to close (useFoodNow): the dishes are
 * offered against what is left of it and logged on it at the dinner hour, as the meal sheet does.
 */
export function FoodSuggest({ onNote }: { onNote: (note: UndoNote) => void }) {
  const titleId = useId();
  const [hidden] = useHiddenNumbers();
  // Read, never asked for here: Hôm nay's TargetCard does that (after the profile check).
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  const food = useFoodNow(targets);
  const totals = food.data?.totals;
  const recent = useQuery(foodRecentQueryOptions).data?.items;
  const { add, remove } = useFoodLog();
  const [busy, setBusy] = useState(false);
  if (
    !totals ||
    !targets ||
    !recent ||
    noKcalTarget(targets) ||
    !(food.lived || foodSuggestTime(new Date()))
  )
    return null;

  const leftKcal =
    (food.targets?.targetKcal ?? targets.targetKcal + (targets.sportKcal ?? 0)) - totals.kcal;
  const ceiling = targets.macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG;
  // As the summary shows protein: whole grams.
  const leftProteinG = ceiling
    ? null
    : (food.targets?.proteinG ?? targets.macros.proteinG) - Math.round(totals.proteinG);
  const picks = suggestFoods({ recent, leftKcal, leftProteinG });
  if (picks.length === 0) return null;

  async function log(chip: RecentFood) {
    setBusy(true);
    try {
      // On the lived day at the dinner hour: now (02:00) would file it on today's date.
      const items = food.lived
        ? await add([chip], atTime(food.day, FOOD_LATE.time))
        : await add([chip]);
      const where = food.lived ? dayInSentence(food.day, localDate(new Date())) : undefined;
      onNote({ text: addedText(items, hidden, where), undo: () => remove(items) });
    } catch {
      // The outbox could not take it (storage full or blocked): the chip stays, nothing was added.
    } finally {
      setBusy(false);
    }
  }

  const n = (x: number) => shown(numberVi(x), hidden);
  return (
    <section aria-labelledby={titleId}>
      {/* One child: the meals list draws its hairline on it (styles.css .rows). */}
      <div className="px-4 pt-3 pb-2">
        <h3 id={titleId} className="t-foot font-semibold text-text-2">
          {food.lived
            ? t("Món quen vừa với phần còn lại")
            : t("Món quen vừa với phần còn lại hôm nay")}
        </h3>
        <ul
          aria-labelledby={titleId}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-2 pb-1 [scrollbar-width:none]"
        >
          {picks.map((chip) => (
            <li key={`${chip.foodId ?? chip.name}|${chip.size}|${chip.quantity}|${chip.kcal}`}>
              <button
                type="button"
                disabled={busy}
                aria-label={t("Ghi {name}", { name: chip.name })}
                className="flex min-h-11 flex-col items-start rounded-2xl bg-fill-3 px-3.5 py-2 text-left whitespace-nowrap active:scale-95 motion-safe:transition-transform"
                onClick={() => void log(chip)}
              >
                <span className="t-sub font-semibold">{chip.name}</span>
                <span className="num t-foot text-text-2">
                  {ceiling
                    ? t("{kcal} kcal", { kcal: n(chip.kcal) })
                    : t("{kcal} kcal · {protein} g đạm", {
                        kcal: n(chip.kcal),
                        protein: n(Math.round(chip.proteinG)),
                      })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
