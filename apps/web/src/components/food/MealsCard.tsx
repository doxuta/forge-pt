import { type FoodLogItem, foodTotals } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { Block, Button } from "konsta/react";
import { useId, useState } from "react";
import { asNew, foodTodayQueryOptions, type Meal, mealOf, useFoodLog } from "../../data/food.ts";
import { ApiError } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { numberVi } from "../../lib/numbers.ts";
import { BowlIcon, ChevronRightIcon, CupIcon, MealIcon, RiceIcon } from "../icons.tsx";
import { ModalSheet, SheetTitle } from "../ModalSheet.tsx";
import { Section } from "../ui.tsx";
import type { UndoNote } from "./UndoToast.tsx";

const MEALS: [Meal, string][] = [
  ["sang", "Bữa sáng"],
  ["trua", "Bữa trưa"],
  ["chieu", "Bữa chiều"],
  ["toi", "Bữa tối"],
];
const _SHORT: Record<Meal, string> = { sang: "Sáng", trua: "Trưa", chieu: "Chiều", toi: "Tối" };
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
        <Button
          large
          rounded
          clear
          type="button"
          className="min-h-11 text-destructive!"
          disabled={busy}
          onClick={onDelete}
        >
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
 * "Bữa hôm nay": today's dishes as an inset list grouped by meal, each meal's calories in its
 * header row; a tap on a dish opens it, to delete it. No log button: the + in the top bar is the
 * one way in.
 */
export function MealsCard({ onNote }: { onNote: (note: UndoNote) => void }) {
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
      <Section id={titleId} title="Bữa hôm nay">
        <div id={MEALS_LIST_ID} className="rows scroll-mt-4">
          {empty ? (
            <p className="px-4 py-3 t-sub text-text-2">Chưa ghi món nào hôm nay.</p>
          ) : (
            MEALS.map(([meal, label]) => {
              const items = data.items.filter((item) => mealOf(item.loggedAt) === meal);
              if (items.length === 0) return null;
              const { kcal, approx } = foodTotals(items);
              return (
                <section key={meal} aria-label={label}>
                  <div className="flex items-baseline justify-between gap-2 px-4 pt-3 pb-1">
                    <h3 className="t-head text-text-2">{label}</h3>
                    {!hidden && (
                      <span className="t-foot text-text-2 num">
                        {`${approx ? "≈ " : ""}${numberVi(kcal)} kcal`}
                      </span>
                    )}
                  </div>
                  <ul className="[&>li+li>button]:border-t [&>li+li>button]:border-separator">
                    {items.map((item) => (
                      <li key={item.id} className="pl-4">
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center gap-3 py-2.5 pr-4 text-left"
                          onClick={() => setOpen(item)}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block t-body">{item.name}</span>{" "}
                            <span className="block t-sub text-text-2">
                              {lineDetail(item, hidden)}
                            </span>
                          </span>
                          <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </div>
      </Section>
      {open && (
        <FoodLineSheet item={open} hidden={hidden} onClose={() => setOpen(null)} onNote={onNote} />
      )}
    </>
  );
}
