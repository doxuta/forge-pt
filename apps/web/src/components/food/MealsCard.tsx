import {
  FOOD_QTY,
  type FoodLogItem,
  foodDayOk,
  foodTimeMoved,
  foodTotals,
  localDate,
  nutrientsFor,
  type RecentFood,
} from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Block, Button } from "konsta/react";
import { useEffect, useId, useState } from "react";
import { saveDayMarks } from "../../data/dayMarks.ts";
import {
  asNew,
  atTime,
  foodDayQueryOptions,
  foodTodayQueryOptions,
  type Meal,
  mealOf,
  setFoodShownDay,
  timeOf,
  useFoodLog,
  useFoodNow,
  useUnsavedFood,
} from "../../data/food.ts";
import { ApiError } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import { dayWord } from "../DayFlagSheet.tsx";
import { BowlIcon, ChevronRightIcon, CupIcon, MealIcon, RiceIcon } from "../icons.tsx";
import { ModalSheet, SheetTitle } from "../ModalSheet.tsx";
import { savedTargets, targetsQueryOptions } from "../TargetCard.tsx";
import { EmptyState, Section } from "../ui.tsx";
import { useStore } from "./FoodLogSheet.tsx";
import { FoodSuggest } from "./FoodSuggest.tsx";
import {
  DayChoice,
  dayInSentence,
  EatenAt,
  perServing,
  proteinAsk,
  proteinNotGiven,
  round1,
  type Serving,
  ServingFields,
  Servings,
  SizeChoice,
  servingsTotal,
} from "./fields.tsx";
import type { UndoNote } from "./UndoToast.tsx";

// Vietnamese keys, translated where they show.
const MEALS: [Meal, string][] = [
  ["sang", "Bữa sáng"],
  ["trua", "Bữa trưa"],
  ["chieu", "Bữa chiều"],
  ["toi", "Bữa tối"],
];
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
 * "L × 1 · 679 kcal · 41 g đạm"; a typed-in dish has no size and its numbers are exact. Under
 * Ẩn số the kcal and grams go; size and servings stay, as the name does: they say what was eaten.
 */
export function lineDetail(item: FoodLogItem, hidden: boolean): string {
  const parts = item.size ? [`${item.size} × ${numberVi(item.quantity)}`] : [];
  parts.push(`${shown(numberVi(item.kcal), hidden)} kcal`);
  parts.push(
    // A dish typed in with its protein left empty has none on record: not "0 g đạm".
    item.foodId === null && proteinNotGiven(item)
      ? t("chưa nhập đạm")
      : t("{protein} g đạm", { protein: shown(numberVi(Math.round(item.proteinG)), hidden) }),
  );
  return parts.join(" · ");
}

/**
 * One logged dish, of today or a past day: change its servings, the day and time it was eaten,
 * for a store dish its size (S/M/L) and, for a dish typed in or estimated by AI, its kcal and
 * protein; or delete it. A store dish's numbers follow its size and servings (the server
 * recomputes them from the store). Every change is one edit: the line logged again, as changed,
 * in the old one's place. Render only while open.
 */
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
  const { add, remove, replace } = useFoodLog();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const custom = item.foodId === null;
  const base = perServing(item);
  const [quantity, setQuantity] = useState(item.quantity);
  const eaten = new Date(item.loggedAt);
  const lineDay = localDate(eaten);
  const today = localDate(new Date());
  // The day picked; one that midnight has pushed off the day choice's week is the line's own.
  const [picked, setDay] = useState(lineDay);
  const day = foodDayOk(picked, today) ? picked : lineDay;
  // The time typed, null while untouched: then the line's own, or on another day one that fits
  // it (00:40 moved back a day is last night's dinner, not that day's breakfast).
  const [typedTime, setTime] = useState<string | null>(null);
  const time = typedTime ?? foodTimeMoved(timeOf(eaten), lineDay, day, new Date());
  const [kcal, setKcal] = useState(String(base.kcal));
  const [protein, setProtein] = useState(numberVi(base.proteinG));
  // A store dish's size: its numbers at another size come from the dish list, which loads here.
  const [size, setSize] = useState(item.size);
  const store = useStore(!custom);
  const food = store && store !== "failed" && item.foodId ? store.foodById(item.foodId) : undefined;

  // The field shows minutes only: an untouched time on its own day keeps the line's exact instant.
  const timeChanged = day !== lineDay || time !== timeOf(eaten);
  const at = timeChanged ? atTime(day, time) : eaten;
  // Judged on the day picked: 20:30 has not come on today at 00:45, and has on yesterday.
  const future = at > new Date();
  const typed = kcal !== String(base.kcal) || protein !== numberVi(base.proteinG);
  /** The numbers at `q` servings; null while typed numbers cannot be logged. */
  const totalAt = (q: number): Serving | null => {
    if (size !== item.size) return food && size ? nutrientsFor(food, size, q) : null;
    if (q === item.quantity && !typed) return item; // untouched: exactly as logged, no drift
    // A custom line also keeps within what a custom line may hold.
    if (custom) return servingsTotal(base, kcal, protein, q);
    const scale = (x: number | null) => (x === null ? null : round1((x * q) / item.quantity));
    return {
      kcal: Math.round((item.kcal * q) / item.quantity),
      proteinG: scale(item.proteinG) ?? 0,
      fatG: scale(item.fatG),
      carbG: scale(item.carbG),
    };
  };
  const total = totalAt(quantity);
  const changed = quantity !== item.quantity || size !== item.size || timeChanged || typed;
  // Typed numbers whose protein alone passes the kcal: asked once, a second tap saves them.
  const [asked, setAsked] = useState<string | null>(null);
  const numbers = total && `${total.kcal}|${total.proteinG}`;
  const ask = custom && typed && total ? proteinAsk(total.kcal, total.proteinG) : null;

  async function onSave() {
    if (!total || future || !changed) return;
    if (ask && asked !== numbers) return setAsked(numbers);
    const { id: _id, loggedAt: _at, ...rest } = item;
    const line: RecentFood = {
      ...rest,
      size,
      quantity,
      kcal: total.kcal,
      proteinG: total.proteinG,
      fatG: total.fatG,
      carbG: total.carbG,
    };
    setBusy(true);
    let next: FoodLogItem;
    try {
      next = await replace(item, line, at);
    } catch {
      setBusy(false);
      setFailed(t("Không lưu được. Thử lại."));
      return;
    }
    // Hoàn tác puts the dish back as it was, on its old day at its old time. A dish moved to
    // another day leaves the list he is looking at: the note says where it went.
    onNote({
      text:
        day === lineDay
          ? t("Đã sửa {name}.", { name: item.name })
          : t("Đã chuyển {name} sang {day}.", {
              name: item.name,
              day: dayInSentence(day, today),
            }),
      undo: () => replace(next, asNew(item), new Date(item.loggedAt)),
    });
    onClose();
  }

  async function onDelete() {
    setBusy(true);
    try {
      await remove([item]);
    } catch {
      setBusy(false);
      setFailed(t("Không xóa được món. Thử lại."));
      return;
    }
    // Hoàn tác logs a copy under a new id at the same time, so it lands in the same meal.
    onNote({
      text: t("Đã xóa {name}.", { name: item.name }),
      undo: () => add([asNew(item)], new Date(item.loggedAt)),
    });
    onClose();
  }

  const shownLine = { ...item, size, quantity, ...(total ?? {}) };
  return (
    <ModalSheet label={item.name} onClose={onClose}>
      <SheetTitle onClose={onClose}>{item.name}</SheetTitle>
      <p className="px-4 pt-1 t-sub text-text-2">{lineDetail(shownLine, hidden)}</p>
      <div className="space-y-2 pt-3">
        <EatenAt
          value={time}
          day={day}
          future={future}
          onChange={(value) => setTime(value || null)}
          onDay={setDay}
        />
        {size && (
          <div className="flex min-h-11 items-center justify-between gap-3 px-4">
            <span className="t-body">{t("Cỡ phần")}</span>
            <SizeChoice
              size={size}
              // Another size needs the dish list for its numbers: held back until it is here.
              off={(s) => s !== item.size && !food}
              onChange={setSize}
            />
          </div>
        )}
        {custom && (
          <div className="space-y-2 px-4">
            <ServingFields
              kcal={kcal}
              protein={protein}
              valid={total !== null}
              hidden={hidden}
              onChange={(change) => {
                if (change.kcal !== undefined) setKcal(change.kcal);
                if (change.protein !== undefined) setProtein(change.protein);
              }}
            />
          </div>
        )}
        <div className="flex min-h-11 items-center justify-between gap-3 px-4">
          <span className="t-body">{t("Số phần")}</span>
          <Servings
            quantity={quantity}
            more={totalAt(quantity + FOOD_QTY.step) !== null}
            onChange={setQuantity}
          />
        </div>
      </div>
      <Block className="space-y-3">
        <Button
          large
          rounded
          type="button"
          className="min-h-11"
          disabled={busy || !changed || !total || future}
          onClick={onSave}
        >
          {t("Lưu")}
        </Button>
        <Button
          large
          rounded
          clear
          type="button"
          className="min-h-11 text-destructive!"
          disabled={busy}
          onClick={onDelete}
        >
          {lineDay === today ? t("Xóa khỏi hôm nay") : t("Xóa món này")}
        </Button>
        {ask && asked === numbers && (
          <p role="alert" className="text-center">
            {ask}
          </p>
        )}
        {failed && (
          <p role="alert" className="text-center">
            {failed}
          </p>
        )}
      </Block>
    </ModalSheet>
  );
}

/**
 * "Bữa hôm nay": today's dishes as an inset list grouped by meal and in the order eaten, each with
 * its time and each meal's calories in its header row; a tap on a dish opens it, to change or
 * delete it. The day switch in the header lists one of the 7 days before instead, to fix what was
 * logged there (online only: a past day has no copy on the device). With dishes there is no log
 * button (the + in the top bar is the way in); an empty today offers the first meal through `onLog`.
 * In the small hours the card opens on the day still being lived (useFoodNow), which its switch
 * names "Hôm qua": the dinner logged at 02:00 shows where he looks; today is one pick away.
 */
export function MealsCard({
  onNote,
  onLog,
}: {
  onNote: (note: UndoNote) => void;
  /** Opens the meal sheet; absent, an empty day only says so. */
  onLog?: () => void;
}) {
  const titleId = useId();
  const today = localDate(new Date());
  const queryClient = useQueryClient();
  // "Ăn đủ" marks (TodayTargets.dayMarks), read from the copy Hôm nay already asked for.
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  const marks = targets?.dayMarks;
  // The card's own day: today, or before 04:00 the day being lived (today again if it cannot be
  // read).
  const own = useFoodNow(targets).day;
  // null: its own day, whichever that is (Hôm nay left open overnight moves on with it); so is a
  // picked day that midnight has pushed out of the week the switch lists.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && foodDayOk(picked, today) ? picked : own;
  const past = day !== today;
  const todays = useQuery(foodTodayQueryOptions);
  const pastDay = useQuery({ ...foodDayQueryOptions(day), enabled: past });
  const [hidden] = useHiddenNumbers();
  const [open, setOpen] = useState<FoodLogItem | null>(null);
  const { remove, retry } = useFoodLog();
  // A dish the server refused never vanishes unsaid: the note says so as it happens (in place of
  // "Đã thêm …", so with no Hoàn tác), and the dish stays here, marked as not saved.
  const unsaved = useUnsavedFood((items) =>
    onNote({
      text:
        items.length === 1
          ? t("Chưa lưu được {name}. Món này chưa được tính.", { name: items[0]?.name ?? "" })
          : t("Chưa lưu được {n} món. Các món này chưa được tính.", { n: items.length }),
    }),
  );
  // The meal sheet opens on the day picked here; with none it picks as this card does (today, or
  // the day being lived).
  useEffect(() => {
    setFoodShownDay(day === own ? null : day);
    return () => setFoodShownDay(null);
  }, [day, own]);
  if (todays.error instanceof ApiError && todays.error.status < 500) return null;
  if (!todays.data) return null;
  const data = past ? pastDay.data : todays.data;

  // The sheet sits outside the card, so no card ever traps it under a later one.
  return (
    <>
      <Section
        id={titleId}
        title={t("Bữa ăn")}
        action={
          <DayChoice
            value={day}
            // h-11, not min-h: WebKit keeps a native select at its own 23pt under a min-height.
            className="press-dim -my-3 h-11 t-body text-ink"
            onChange={(d) => setPicked(d === own ? null : d)}
          />
        }
      >
        <div id={MEALS_LIST_ID} className="rows scroll-mt-4">
          {unsaved.length > 0 && (
            <section aria-label={t("Chưa lưu được")}>
              <h3 className="px-4 pt-3 pb-1 t-head text-text-2">{t("Chưa lưu được")}</h3>
              <ul className="[&>li+li]:border-t [&>li+li]:border-separator">
                {unsaved.map((item) => (
                  <li key={item.id} className="ml-4 flex items-center gap-1 pr-2">
                    <span className="min-w-0 flex-1 py-2.5">
                      <span className="block t-body">{item.name}</span>{" "}
                      <span className="block t-sub text-text-2">
                        {`${dayWord(localDate(new Date(item.loggedAt)), today)} ${timeOf(new Date(item.loggedAt))} · ${lineDetail(item, hidden)}`}
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={t("Ghi lại {name}", { name: item.name })}
                      className="press-dim min-h-11 min-w-11 shrink-0 px-2 t-sub font-semibold text-ink"
                      onClick={() => void retry(item).catch(() => {})}
                    >
                      {t("Ghi lại")}
                    </button>
                    <button
                      type="button"
                      aria-label={t("Bỏ {name}", { name: item.name })}
                      className="press-dim min-h-11 min-w-11 shrink-0 px-2 t-sub font-semibold text-destructive"
                      onClick={() => void remove([item]).catch(() => {})}
                    >
                      {t("Bỏ")}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="px-4 pt-1 pb-3 t-foot text-text-2">
                {t(
                  "Máy chủ không nhận nên các món này chưa được tính. Bấm Ghi lại để gửi lần nữa. Nếu vẫn không được, xem lại ngày giờ trên điện thoại.",
                )}
              </p>
            </section>
          )}
          {!data ? (
            pastDay.isError && (
              <p className="px-4 py-3 t-sub text-text-2">
                {t("Cần mạng để xem các món của ngày này.")}
              </p>
            )
          ) : data.items.length === 0 && marks?.some((m) => m.day === day && m.food) ? (
            // His word that he ate to his targets that day: shown as such, with no dish made up.
            <div className="flex min-h-11 items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1 t-sub text-text">
                {t("Bạn đã đánh dấu ngày này ăn đủ chỉ tiêu. Không có món nào được ghi.")}
              </span>
              <button
                type="button"
                className="press-dim min-h-11 shrink-0 px-2 t-sub font-semibold text-ink"
                onClick={() =>
                  void saveDayMarks(queryClient, [day], { food: false }).catch(() => {})
                }
              >
                {t("Bỏ đánh dấu")}
              </button>
            </div>
          ) : data.items.length === 0 ? (
            // An empty day with a job: the meal glyph and, for today, the one action that fills it.
            <div className="p-4">
              <EmptyState
                Icon={MealIcon}
                tone="kcal"
                {...(day === own &&
                  onLog && { action: { label: t("Ghi bữa đầu tiên"), onClick: onLog } })}
              >
                {past ? t("Chưa ghi món nào ngày này.") : t("Chưa ghi món nào hôm nay.")}
              </EmptyState>
            </div>
          ) : (
            MEALS.map(([meal, label]) => {
              const items = data.items.filter((item) => mealOf(item.loggedAt) === meal);
              if (items.length === 0) return null;
              const { kcal } = foodTotals(items);
              return (
                <section key={meal} aria-label={t(label)}>
                  <div className="flex items-baseline justify-between gap-2 px-4 pt-3 pb-1">
                    <h3 className="t-head text-text-2">{t(label)}</h3>
                    {!hidden && (
                      <span className="t-foot text-text-2 num">{`${numberVi(kcal)} kcal`}</span>
                    )}
                  </div>
                  <ul className="[&>li+li>button]:border-t [&>li+li>button]:border-separator">
                    {items.map((item) => (
                      <li key={item.id} className="pl-4">
                        <button
                          type="button"
                          className="press-dim flex min-h-11 w-full items-center gap-3 py-2.5 pr-4 text-left"
                          onClick={() => setOpen(item)}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block t-body">{item.name}</span>{" "}
                            <span className="block t-sub text-text-2">
                              {`${timeOf(new Date(item.loggedAt))} · ${lineDetail(item, hidden)}`}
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
          {/* The card's own day only: his usual dishes that fit what is left of it. */}
          {day === own && <FoodSuggest onNote={onNote} />}
        </div>
      </Section>
      {open && (
        <FoodLineSheet item={open} hidden={hidden} onClose={() => setOpen(null)} onNote={onNote} />
      )}
    </>
  );
}
