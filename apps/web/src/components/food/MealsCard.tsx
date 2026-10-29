import { type FoodLogItem, foodTotals } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { Block, Button } from "konsta/react";
import { useId, useState } from "react";
import { asNew, foodTodayQueryOptions, type Meal, mealOf, useFoodLog } from "../../data/food.ts";
import { ApiError } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { numberVi } from "../../lib/numbers.ts";
import { BowlIcon, ChevronRightIcon, CupIcon, MealIcon, PlusIcon, RiceIcon } from "../icons.tsx";
import { ModalSheet, SheetTitle } from "../ModalSheet.tsx";
import { CardHeader, IconDisc, Panel, TILE } from "../ui.tsx";
import type { UndoNote } from "./UndoToast.tsx";

const MEALS: [Meal, string][] = [
  ["sang", "Bữa sáng"],
  ["trua", "Bữa trưa"],
  ["chieu", "Bữa chiều"],
  ["toi", "Bữa tối"],
];
const SHORT: Record<Meal, string> = { sang: "Sáng", trua: "Trưa", chieu: "Chiều", toi: "Tối" };
// Each meal its own colour, so the day reads at a glance; the meal's name is always beside it.
// Literal class names, so Tailwind finds them.
const MEAL_BAR: Record<Meal, string> = {
  sang: "bg-streak",
  trua: "bg-kcal",
  chieu: "bg-protein",
  toi: "bg-workout",
};
const MEAL_TINT: Record<Meal, string> = {
  sang: "bg-streak/15 text-streak",
  trua: "bg-kcal/15 text-kcal",
  chieu: "bg-protein/15 text-protein",
  toi: "bg-workout/15 text-workout",
};

/**
 * A dish's icon from its name: a bowl, a cup or a plate of rice. ponytail: words, not the store's
 * category, so Hôm nay never loads foods.json (spec B.5); a dish no word matches gets the fork.
 */
export function dishIcon(name: string): typeof MealIcon {
  const n = name.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
  if (/\bbanh mi\b/.test(n)) return MealIcon; // a sandwich, not noodles
  if (/\b(pho|bun|mi|hu tieu|mien|chao|banh canh|cao lau|lau|sup|canh)\b/.test(n)) return BowlIcon;
  if (/\b(ca phe|tra|sua|nuoc|sinh to|bia|whey|ruou|cacao|ca cao)\b/.test(n)) return CupIcon;
  if (/\b(com|xoi)\b/.test(n)) return RiceIcon;
  return MealIcon;
}

export const MEALS_LIST_ID = "bua-hom-nay";

/**
 * "L × 1 · ≈ 679 kcal · 41 g đạm"; a typed-in dish has no size and its numbers are exact. Under
 * Ẩn số the kcal and grams go; size and servings stay, as the name does: they say what was eaten.
 */
export function lineDetail(item: FoodLogItem, hidden: boolean): string {
  const parts = item.size ? [`${item.size} × ${numberVi(item.quantity)}`] : [];
  parts.push(`${item.estimate && !hidden ? "≈ " : ""}${shown(numberVi(item.kcal), hidden)} kcal`);
  parts.push(`${shown(numberVi(Math.round(item.proteinG)), hidden)} g đạm`);
  return parts.join(" · ");
}

/** One logged dish: what it was, and "Xóa khỏi hôm nay". Render only while open. */
function FoodLineSheet({
  item,
  hidden,
  onClose,
  onNote,
}: {
  item: FoodLogItem;
  hidden: boolean;
  onClose: () => void;
  onNote: (note: UndoNote) => void;
}) {
  const { add, remove } = useFoodLog();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onDelete() {
    setBusy(true);
    try {
      await remove([item]);
    } catch {
      setBusy(false);
      setFailed(true);
      return;
    }
    // Hoàn tác logs a copy under a new id at the same time, so it lands in the same meal.
    onNote({
      text: `Đã xóa ${item.name}.`,
      undo: () => add([asNew(item)], new Date(item.loggedAt)),
    });
    onClose();
  }

  return (
    <ModalSheet label={item.name} onClose={onClose}>
      <SheetTitle>{item.name}</SheetTitle>
      <p className="px-4 pt-1 text-[15px] text-text-2">{lineDetail(item, hidden)}</p>
      <Block className="space-y-3">
        <Button large rounded type="button" className="min-h-11" disabled={busy} onClick={onDelete}>
          Xóa khỏi hôm nay
        </Button>
        {failed && (
          <p role="alert" className="text-center">
            Không xóa được món. Thử lại.
          </p>
        )}
        <Button clear rounded type="button" className="min-h-11" onClick={onClose}>
          Đóng
        </Button>
      </Block>
    </ModalSheet>
  );
}

/**
 * "Món đã ghi": today's dishes by meal, under the "Bữa hôm nay" tile (a second "Bữa hôm nay" right
 * below it read as the same block twice); a tap on a dish opens it, to delete it.
 */
export function MealsCard({
  onLog,
  onNote,
}: {
  onLog: () => void;
  onNote: (note: UndoNote) => void;
}) {
  const titleId = useId();
  const { data, error } = useQuery(foodTodayQueryOptions);
  const [hidden] = useHiddenNumbers();
  const [open, setOpen] = useState<FoodLogItem | null>(null);
  if (error instanceof ApiError && error.status < 500) return null;
  if (!data) return null;
  const empty = data.items.length === 0;

  // The sheet sits outside the card, so no card ever traps it under a later one.
  return (
    <>
      <Panel id={MEALS_LIST_ID} aria-labelledby={titleId} className="scroll-mt-4">
        <CardHeader
          id={titleId}
          Icon={MealIcon}
          tone="kcal"
          title="Món đã ghi"
          action={
            !empty && (
              <button
                type="button"
                className="-mr-2 flex min-h-11 items-center gap-1 rounded-full px-2 text-[15px] text-ink"
                onClick={onLog}
              >
                <PlusIcon className="size-5" />
                Ghi thêm
              </button>
            )
          }
        />
        {empty ? (
          <>
            <p className="mt-1 text-[15px] text-text-2">Chưa ghi món nào hôm nay.</p>
            <Button large rounded outline type="button" className="mt-3 min-h-11" onClick={onLog}>
              Ghi bữa ăn
            </Button>
          </>
        ) : (
          MEALS.map(([meal, label]) => {
            const items = data.items.filter((item) => mealOf(item.loggedAt) === meal);
            if (items.length === 0) return null;
            const { kcal, approx } = foodTotals(items);
            // The meal's share of today's calories, as the width of its bar.
            const share = data.totals.kcal > 0 ? Math.round((kcal / data.totals.kcal) * 100) : 0;
            return (
              <div key={meal} className="mt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] leading-5 font-semibold">{label}</h3>
                  {!hidden && (
                    <span className="text-[13px] font-semibold text-text-2 tabular-nums">
                      {`${approx ? "≈ " : ""}${numberVi(kcal)} kcal · ${share}%`}
                    </span>
                  )}
                </div>
                {/* Under Ẩn số the bar is an empty track: its width would tell the share. */}
                <div
                  aria-hidden="true"
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-card-2"
                >
                  {!hidden && (
                    <span
                      className={`block h-full rounded-full ${MEAL_BAR[meal]}`}
                      style={{ width: `${share}%` }}
                    />
                  )}
                </div>
                <ul className="divide-y divide-separator">
                  {items.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="flex min-h-11 w-full items-center gap-3 py-2 text-left"
                        onClick={() => setOpen(item)}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex size-9 shrink-0 items-center justify-center rounded-full ${MEAL_TINT[meal]}`}
                        >
                          {(() => {
                            const Icon = dishIcon(item.name);
                            return <Icon className="size-5" />;
                          })()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{item.name}</span>{" "}
                          <span className="block text-[15px] text-text-2">
                            {lineDetail(item, hidden)}
                          </span>
                        </span>
                        <ChevronRightIcon className="size-5 shrink-0 text-text-2/60" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </Panel>
      {open && (
        <FoodLineSheet item={open} hidden={hidden} onClose={() => setOpen(null)} onNote={onNote} />
      )}
    </>
  );
}

/**
 * "Bữa hôm nay" as a half-width tile of Hôm nay's grid, top-aligned and full however tall the
 * weight tile beside it makes it: how many dishes, each meal's calories as a small bar, the last
 * three dishes and "Xem các món" at the foot; a tap scrolls to the list. With nothing logged yet a
 * tap opens "Ghi bữa ăn" instead. Under Ẩn số the bars go.
 */
export function MealsTile({ onLog }: { onLog: () => void }) {
  const { data, error } = useQuery(foodTodayQueryOptions);
  const [hidden] = useHiddenNumbers();
  if (error instanceof ApiError && error.status < 500) return null;
  if (!data) return null;
  const count = data.items.length;
  const latest = data.items.slice(-3).reverse();
  const perMeal = MEALS.map(([meal]) => ({
    meal,
    kcal: foodTotals(data.items.filter((item) => mealOf(item.loggedAt) === meal)).kcal,
  }));
  const top = Math.max(...perMeal.map((m) => m.kcal), 1);
  const toList = () =>
    document.getElementById(MEALS_LIST_ID)?.scrollIntoView?.({
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  const said =
    count === 0
      ? "Bữa hôm nay: chưa ghi món nào. Ghi bữa ăn"
      : `Bữa hôm nay: ${count} món, gần nhất ${latest[0]?.name}. Xem danh sách`;
  return (
    <button
      type="button"
      aria-label={said}
      className={`${TILE} text-left`}
      onClick={count === 0 ? onLog : toList}
    >
      <span className="flex items-center gap-2">
        <IconDisc Icon={MealIcon} tone="kcal" size="sm" />
        <span className="text-[15px] leading-5 font-semibold">Bữa hôm nay</span>
      </span>
      <span className="mt-2 block">
        <span className="font-rounded text-[28px] leading-8 font-bold text-kcal tabular-nums">
          {count}
        </span>
        <span className="ml-1 text-[15px] font-semibold text-text-2">món</span>
      </span>
      {!hidden && (
        <span aria-hidden="true" className="mt-2 block space-y-1.5">
          {perMeal.map(({ meal, kcal }) => (
            <span key={meal} className="flex items-center gap-2 text-[13px] leading-4 text-text-2">
              <span className="w-10 shrink-0">{SHORT[meal]}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-card-2">
                {kcal > 0 && (
                  <span
                    className={`block h-full rounded-full ${MEAL_BAR[meal]}`}
                    style={{ width: `${Math.max(8, Math.round((kcal / top) * 100))}%` }}
                  />
                )}
              </span>
            </span>
          ))}
        </span>
      )}
      {count === 0 ? (
        <span className="mt-3 block text-[13px] leading-[18px] text-text-2">
          Chưa ghi món nào. Ăn gì thì ghi lại để cộng vào calo hôm nay.
        </span>
      ) : (
        <span className="mt-3 block">
          <span className="block text-[13px] leading-[18px] text-text-2">Gần nhất</span>
          {latest.map((item) => {
            const Icon = dishIcon(item.name);
            return (
              <span key={item.id} className="mt-1.5 flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full ${MEAL_TINT[mealOf(item.loggedAt)]}`}
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="truncate text-[15px] leading-5 font-semibold">{item.name}</span>
              </span>
            );
          })}
        </span>
      )}
      <span className="mt-auto flex items-center gap-0.5 pt-3 text-[15px] leading-5 text-ink">
        {count === 0 ? (
          <>
            <PlusIcon className="size-4" />
            Ghi bữa ăn
          </>
        ) : (
          <>
            Xem các món
            <ChevronRightIcon className="size-4" />
          </>
        )}
      </span>
    </button>
  );
}
