import { type FoodLogItem, foodTotals } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { Block, Button, Card } from "konsta/react";
import { useId, useState } from "react";
import { asNew, foodTodayQueryOptions, type Meal, mealOf, useFoodLog } from "../../data/food.ts";
import { ApiError } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { numberVi } from "../../lib/numbers.ts";
import { ChevronRightIcon, PlusIcon } from "../icons.tsx";
import { ModalSheet } from "../ModalSheet.tsx";
import type { UndoNote } from "./UndoToast.tsx";

const MEALS: [Meal, string][] = [
  ["sang", "Bữa sáng"],
  ["trua", "Bữa trưa"],
  ["chieu", "Bữa chiều"],
  ["toi", "Bữa tối"],
];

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
      <div className="px-4 pt-6">
        <h2 className="text-[22px] leading-7 font-bold">{item.name}</h2>
        <p className="mt-1 text-[15px] text-text/70">{lineDetail(item, hidden)}</p>
      </div>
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

/** "Bữa hôm nay": today's dishes by meal; a tap on one opens it, to delete it. */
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

  // The sheet sits outside the card: a Konsta Block is "z-10 relative" and would trap it.
  return (
    <>
      <Card raised>
        <section aria-labelledby={titleId}>
          <div className="-mt-1 flex items-center justify-between gap-2">
            <h2 id={titleId} className="text-[20px] leading-[25px] font-bold">
              Bữa hôm nay
            </h2>
            {!empty && (
              <button
                type="button"
                className="-mr-2 flex min-h-11 items-center gap-1 rounded-full px-2 text-[15px] text-accent"
                onClick={onLog}
              >
                <PlusIcon className="size-5" />
                Ghi thêm
              </button>
            )}
          </div>
          {empty ? (
            <>
              <p className="mt-2 text-[15px] text-text/70">Chưa ghi món nào hôm nay.</p>
              <Button large rounded outline type="button" className="mt-3 min-h-11" onClick={onLog}>
                Ghi bữa ăn
              </Button>
            </>
          ) : (
            MEALS.map(([meal, label]) => {
              const items = data.items.filter((item) => mealOf(item.loggedAt) === meal);
              if (items.length === 0) return null;
              const { kcal, approx } = foodTotals(items);
              return (
                <div key={meal} className="mt-3">
                  <div className="flex items-baseline justify-between gap-2 border-b border-black/5 pb-1">
                    <h3 className="text-[13px] font-semibold tracking-wide text-text/65 uppercase">
                      {label}
                    </h3>
                    {!hidden && (
                      <span className="text-[13px] font-semibold text-text/65 tabular-nums">
                        {`${approx ? "≈ " : ""}${numberVi(kcal)} kcal`}
                      </span>
                    )}
                  </div>
                  <ul>
                    {items.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left"
                          onClick={() => setOpen(item)}
                        >
                          <span className="min-w-0">
                            <span className="block font-semibold">{item.name}</span>{" "}
                            <span className="block text-[15px] text-text/65">
                              {lineDetail(item, hidden)}
                            </span>
                          </span>
                          <ChevronRightIcon className="size-5 shrink-0 text-text/40" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>
      </Card>
      {open && (
        <FoodLineSheet item={open} hidden={hidden} onClose={() => setOpen(null)} onNote={onNote} />
      )}
    </>
  );
}
