import {
  addDays,
  CUSTOM_MAX,
  FOOD_DAYS_BACK,
  FOOD_QTY,
  FOOD_SIZES,
  type FoodSize,
  localDate,
  nutrientsFor,
  type RecentFood,
} from "@forge/engine";
import { useId } from "react";
import { timeOf } from "../../data/food.ts";
import { t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import { dayWord } from "../DayFlagSheet.tsx";

// What the meal sheet, a logged dish's sheet and the meals card share: typed numbers, a custom
// line's numbers for its servings, the servings stepper, and the day and time a dish was eaten.

/**
 * "650", "1200", "1.200" (Vietnamese) or "1,200" (English): kcal is a whole number, so a dot or a
 * comma before exactly 3 digits only ever groups thousands. Null when not a number.
 */
export function readKcal(text: string): number | null {
  const t = text.trim();
  return /^(?:\d{1,4}|\d{1,2}[.,]\d{3})$/.test(t) ? Number(t.replace(/[.,]/, "")) : null;
}

/** Grams with an optional decimal comma ("30,5"); empty means "not known": 0 g. */
export function readGrams(text: string): number | null {
  const t = text.trim();
  if (t === "") return 0;
  return /^\d{1,3}(?:[.,]\d)?$/.test(t) ? Number(t.replace(",", ".")) : null;
}

/**
 * A dish typed in by hand with the protein left empty is stored with 0 g (readGrams): not a
 * figure of the dish, so its line names the gap instead of "0 g đạm". An AI estimate of 0 g is a
 * real 0.
 */
export const proteinNotGiven = (x: { estimate: boolean; proteinG: number }): boolean =>
  !x.estimate && x.proteinG === 0;

/** A Vietnamese key: shown through t(). */
export const PROTEIN_ASK = "Đạm {protein} g đã là {kcal} kcal. Kiểm tra lại calo rồi bấm lần nữa.";

/**
 * The question to ask once when the typed protein alone is clearly more energy (4 kcal/g) than the
 * typed kcal: "30 kcal" with 30 g of protein is a missed digit. Not a refusal: labels round kcal
 * down and protein counted from nitrogen runs high, so lean meat and whey sit near 4 kcal/g. The
 * slack is the AI estimate check's (25 %), plus 10 kcal for a sauce or a pinch. Null when they fit.
 */
export function proteinAsk(kcal: number, proteinG: number): string | null {
  const fromProtein = Math.round(4 * proteinG);
  return fromProtein > kcal * 1.25 + 10
    ? t(PROTEIN_ASK, { protein: numberVi(proteinG), kcal: numberVi(fromProtein) })
    : null;
}

/** "pizza hải sản" sits among "Phở bò" and "Mì Quảng gà": a dish name starts with a capital. */
export function capitalized(name: string): string {
  const [head = "", ...tail] = name.normalize("NFC").trim();
  return head.toLocaleUpperCase("vi") + tail.join("");
}

/** A custom line's numbers for one serving; fat and carb are null when not known. */
export type Serving = { kcal: number; proteinG: number; fatG: number | null; carbG: number | null };

export const round1 = (x: number) => Math.round(x * 10) / 10;

/** A custom line's numbers for one of its servings (the line holds the total). */
export function perServing(item: RecentFood): Serving {
  const per = (x: number | null) => (x === null ? null : round1(x / item.quantity));
  return {
    kcal: Math.round(item.kcal / item.quantity),
    proteinG: round1(item.proteinG / item.quantity),
    fatG: per(item.fatG),
    carbG: per(item.carbG),
  };
}

/** Every size counts the same: a custom serving is one portion as the user or the AI set it. */
const ONE_SIZE = { S: 1, M: 1, L: 1 };

/**
 * The totals of `quantity` servings with kcal and protein of one serving as typed. Fat and carb
 * follow only while kcal and protein are `base`'s: they no longer fit numbers the user changed.
 * Null when the numbers cannot be read or the total would pass what a custom line may hold.
 */
export function servingsTotal(
  base: Serving,
  kcalText: string,
  proteinText: string,
  quantity: number,
): Serving | null {
  const kcal = readKcal(kcalText);
  const proteinG = readGrams(proteinText);
  if (kcal === null || proteinG === null) return null;
  const kept = kcal === base.kcal && proteinG === base.proteinG;
  const fat = kept ? base.fatG : null;
  const carb = kept ? base.carbG : null;
  const n = nutrientsFor(
    { kcal, proteinG, fatG: fat ?? 0, carbG: carb ?? 0, sizes: ONE_SIZE },
    "M",
    quantity,
  );
  if (n.kcal > CUSTOM_MAX.kcal || [n.proteinG, n.fatG, n.carbG].some((x) => x > CUSTOM_MAX.grams))
    return null;
  return {
    kcal: n.kcal,
    proteinG: n.proteinG,
    fatG: fat === null ? null : n.fatG,
    carbG: carb === null ? null : n.carbG,
  };
}

export const STEP =
  "flex min-h-11 min-w-11 items-center justify-center rounded-full text-2xl leading-none text-ink active:bg-text/5 disabled:text-text/30";

/** "−  1,5  +" in half servings; `more` false holds + back (the total would be too big). */
export function Servings({
  quantity,
  more = true,
  onChange,
}: {
  quantity: number;
  more?: boolean;
  onChange: (quantity: number) => void;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{t("Số phần")}</legend>
      <div className="flex items-center">
        <button
          type="button"
          aria-label={t("Bớt nửa phần")}
          className={STEP}
          disabled={quantity <= FOOD_QTY.min}
          onClick={() => onChange(quantity - FOOD_QTY.step)}
        >
          −
        </button>
        <span aria-live="polite" className="min-w-8 text-center t-head tabular-nums">
          {numberVi(quantity)}
        </span>
        <button
          type="button"
          aria-label={t("Thêm nửa phần")}
          className={STEP}
          disabled={quantity >= FOOD_QTY.max || !more}
          onClick={() => onChange(quantity + FOOD_QTY.step)}
        >
          +
        </button>
      </div>
    </fieldset>
  );
}

const FIELD =
  "mt-1 block min-h-11 w-full rounded-xl bg-fill-3 px-3 t-body text-text outline-none focus-visible:ring-2 focus-visible:ring-ink";

/**
 * Kcal and protein of one serving, as text, with what is wrong with them. Under Ẩn số the fields
 * stay closed: they would show the numbers.
 */
export function ServingFields({
  kcal,
  protein,
  valid,
  hidden,
  onChange,
}: {
  kcal: string;
  protein: string;
  valid: boolean;
  hidden: boolean;
  onChange: (change: { kcal?: string; protein?: string }) => void;
}) {
  const errorId = useId();
  const invalid = valid ? {} : { "aria-invalid": true, "aria-describedby": errorId };
  return (
    <>
      {!hidden && (
        <div className="flex gap-3">
          <label className="min-w-0 flex-1 t-foot text-text-2">
            {t("Calo mỗi phần (kcal)")}
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={kcal}
              onChange={(e) => onChange({ kcal: e.target.value })}
              className={FIELD}
              {...invalid}
            />
          </label>
          <label className="min-w-0 flex-1 t-foot text-text-2">
            {t("Đạm mỗi phần (g)")}
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={protein}
              onChange={(e) => onChange({ protein: e.target.value })}
              className={FIELD}
              {...invalid}
            />
          </label>
        </div>
      )}
      {!valid && (
        <p id={errorId} role="alert" className="t-foot">
          {t(
            "Xem lại số: calo là số nguyên, đạm tính bằng gam, tổng không quá {kcal} kcal và {grams} g.",
            { kcal: numberVi(CUSTOM_MAX.kcal), grams: numberVi(CUSTOM_MAX.grams) },
          )}
        </p>
      )}
    </>
  );
}

/** A Vietnamese key: shown through t(). */
export const FUTURE_TIME = "Giờ này chưa tới. Chọn giờ bạn đã ăn.";

/**
 * Today or one of the FOOD_DAYS_BACK days before it, a native picker: the days a meal can still be
 * logged or fixed on, the ones the server takes and Tuần qua counts.
 */
export function DayChoice({
  value,
  className,
  onChange,
}: {
  value: string;
  className: string;
  onChange: (day: string) => void;
}) {
  const today = localDate(new Date());
  return (
    <select
      aria-label={t("Ngày")}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      {Array.from({ length: FOOD_DAYS_BACK + 1 }, (_, i) => addDays(today, -i)).map((d) => (
        <option key={d} value={d}>
          {dayWord(d, today)}
        </option>
      ))}
    </select>
  );
}

const PICKER =
  "min-h-11 rounded-xl bg-fill-3 px-3 t-body text-text outline-none focus-visible:ring-2 focus-visible:ring-ink";

/** "hôm qua", "hôm nay" or "T2 9/11": a day inside a sentence ("Đã thêm Phở bò cho hôm qua."). */
export const dayInSentence = (day: string, today: string): string =>
  day === today ? t("hôm nay") : day === addDays(today, -1) ? t("hôm qua") : dayWord(day, today);

/**
 * "Giờ ăn": the day (a native picker of the days a meal can be logged on) and a native time
 * picker, never later than now on today. Under them, on today or yesterday, one tap switches to
 * the other: the night owl's dinner logged after midnight, or a dish filed on the wrong side of
 * it. `note` says why the day shown is not today.
 */
export function EatenAt({
  value,
  day,
  future,
  note,
  onChange,
  onDay,
}: {
  value: string;
  day: string;
  future: boolean;
  note?: string | null;
  onChange: (value: string) => void;
  onDay: (day: string) => void;
}) {
  const id = useId();
  const errorId = useId();
  const today = localDate(new Date());
  const yesterday = addDays(today, -1);
  return (
    <div className="px-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <label htmlFor={id} className="t-body">
          {t("Giờ ăn")}
        </label>
        <div className="flex gap-2">
          <DayChoice value={day} className={PICKER} onChange={onDay} />
          <input
            id={id}
            type="time"
            value={value}
            // Any time of a past day has come.
            max={day === today ? timeOf(new Date()) : undefined}
            onChange={(e) => onChange(e.target.value)}
            className={`${PICKER} tabular-nums`}
            {...(future ? { "aria-invalid": true, "aria-describedby": errorId } : {})}
          />
        </div>
      </div>
      {future && (
        <p id={errorId} role="alert" className="t-foot">
          {t(FUTURE_TIME)}
        </p>
      )}
      {(day === today || day === yesterday) && (
        <div className="flex items-center justify-end gap-3">
          {note && <p className="min-w-0 flex-1 t-foot text-text-2">{note}</p>}
          <button
            type="button"
            className="press-dim min-h-11 shrink-0 t-sub font-semibold text-ink"
            onClick={() => onDay(day === today ? yesterday : today)}
          >
            {day === today ? t("Chuyển sang hôm qua") : t("Chuyển sang hôm nay")}
          </button>
        </div>
      )}
    </div>
  );
}

const SEGMENT =
  "rounded-lg px-3 py-1.5 t-sub font-semibold peer-checked:bg-card peer-checked:shadow-sm dark:peer-checked:bg-fill peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-disabled:opacity-40";

/** S, M, L as a segmented control; `off` holds back a size the line could not take. */
export function SizeChoice({
  size,
  off,
  onChange,
}: {
  size: FoodSize;
  off?: (size: FoodSize) => boolean;
  onChange: (size: FoodSize) => void;
}) {
  const name = useId();
  return (
    // Flex on an inner div: older Safari will not lay a fieldset out as flex.
    <fieldset>
      <legend className="sr-only">{t("Cỡ phần")}</legend>
      <div className="flex rounded-xl bg-fill-3 p-0.5">
        {FOOD_SIZES.map((s) => (
          <label key={s} className="relative flex min-h-11 min-w-11 items-center justify-center">
            <input
              type="radio"
              name={name}
              value={s}
              checked={size === s}
              disabled={off?.(s)}
              onChange={() => onChange(s)}
              className="peer absolute inset-0 cursor-pointer opacity-0"
            />
            <span className={SEGMENT}>{s}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
