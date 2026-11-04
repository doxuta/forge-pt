import type { Food } from "@forge/content/foods";
import {
  CUSTOM_MAX,
  FOOD_QTY,
  FOOD_SIZES,
  type FoodEstimate,
  type FoodLogItem,
  type FoodParse,
  type FoodPick,
  type FoodSize,
  foodDayOk,
  localDate,
  normalizeVi,
  nutrientsFor,
  type RecentFood,
} from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { Block, Button, List, ListButton, ListInput } from "konsta/react";
import { type FormEvent, useEffect, useId, useReducer, useRef, useState } from "react";
import { atTime, foodRecentQueryOptions, timeOf, useFoodLog } from "../../data/food.ts";
import { api } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import { isOnline, useOnline } from "../../lib/online.ts";
import { CheckIcon, MicIcon } from "../icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "../ModalSheet.tsx";
import { LinkRow } from "../ui.tsx";
import { WhySheet } from "../WhySheet.tsx";
import {
  capitalized,
  EatenAt,
  proteinAsk,
  readGrams,
  readKcal,
  ServingFields,
  Servings,
  servingsTotal,
} from "./fields.tsx";
import { addedText, type UndoNote } from "./UndoToast.tsx";

type Store = typeof import("@forge/content/foods");

/** A dish on offer in the sheet, as the user has set it. */
type Candidate = { food: Food; size: FoodSize; quantity: number; checked: boolean };

/** A dish the store lacks, as the AI estimated it; kcal and protein of one portion as typed. */
type Guess = { e: FoodEstimate; quantity: number; checked: boolean; kcal: string; protein: string };

// The dish list loads with the sheet, never with Hôm nay. One load per app run; a failed one
// (chunk missing offline before the app was ever cached) is tried again next time.
let storeLoad: Promise<Store> | null = null;
function loadStore(): Promise<Store> {
  storeLoad ??= import("@forge/content/foods").catch((err: unknown) => {
    storeLoad = null;
    throw err;
  });
  return storeLoad;
}

function useStore(): Store | "failed" | null {
  const [store, setStore] = useState<Store | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    loadStore().then(
      (s) => live && setStore(s),
      () => live && setStore("failed"),
    );
    return () => {
      live = false;
    };
  }, []);
  return store;
}

/** The server gives AI 12 s for a whole parse, repairs included; past that it answers with search. */
const PARSE_TIMEOUT_MS = 15_000;

const parseMeal = (text: string) =>
  api<FoodParse>("/api/food/parse", {
    method: "POST",
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(PARSE_TIMEOUT_MS),
  });

// The notes are Vietnamese keys, translated where they show (t() reads the language when called).
// The server answers "search" both when AI did not match and when it was never reached (resting,
// down, too slow), so the note is true for both: AI did not read it, not "did not understand".
const FALLBACK_NOTE =
  "AI chưa đọc được câu này. Đây là các món tìm theo chữ bạn gõ, xem lại trước khi thêm.";
// The request never reached the server (weak signal): the guesses are ticked, so say what they are.
const NOT_SENT_NOTE =
  "Không gửi được cho AI. Đây là các món tìm theo chữ bạn gõ, xem lại trước khi thêm.";
const NOTHING_NOTE = "Không thấy món nào khớp. Thử tên khác, hoặc bấm Tự nhập món.";
// The error ranges behind it live in the library card edu.nutrition.food_estimates.
const ESTIMATE_NOTE = "Số calo của món là ước tính.";
const GUESS_NOTE = "Món lạ do AI ước tính, có thể lệch nhiều. Sửa số nếu bạn biết rõ hơn.";
// A line holds at most FOOD_QTY.max servings, and a bigger amount (typed, or read by AI) is cut to
// it: say so, so 12 egg whites do not quietly become 10.
const MAX_NOTE =
  "Mỗi dòng tối đa {n} phần. Ăn nhiều hơn thì thêm dòng này, rồi ghi phần còn lại thêm một lần nữa.";

const guessOf = (e: FoodEstimate): Guess => ({
  e,
  quantity: 1,
  checked: true,
  kcal: String(e.kcal),
  protein: numberVi(e.proteinG),
});

/**
 * The line a guess logs: a custom entry (numbers are the line total) flagged as an estimate. Null
 * while its numbers cannot be logged.
 */
function guessLine(g: Guess): RecentFood | null {
  const total = servingsTotal(g.e, g.kcal, g.protein, g.quantity);
  return (
    total && {
      foodId: null,
      name: capitalized(g.e.name),
      size: null,
      quantity: g.quantity,
      ...total,
      estimate: true,
    }
  );
}

const toCandidates = (store: Store, picks: FoodPick[], checked: boolean): Candidate[] =>
  picks.flatMap((p) => {
    const food = store.foodById(p.foodId);
    return food ? [{ food, size: p.size, quantity: p.quantity, checked }] : [];
  });

/** `first`, then each of `rest` whose dish is not among them. */
function joined(first: Candidate[], rest: Candidate[]): Candidate[] {
  const ids = new Set(first.map((c) => c.food.id));
  return [...first, ...rest.filter((c) => !ids.has(c.food.id))];
}

/**
 * The typed text searched on the device: every dish that matches it whole ("pho" gives the phở),
 * or else the best dish of each part ("1 tô phở bò thêm trứng" gives phở bò and an egg). A typed
 * weight is each dish's own servings. Ticked dishes stay on top.
 */
function searched(store: Store, text: string, ticked: Candidate[]): Candidate[] {
  const { quantity, foods, grams } = store.searchFoods(text);
  const found =
    foods.length > 0
      ? foods.map(
          (food): Candidate => ({
            food,
            size: "M",
            quantity: grams ? store.servingsIn(food, grams) : quantity,
            checked: false,
          }),
        )
      : toCandidates(store, store.guessFoods(text), false);
  return joined(ticked, found);
}

const lineOf = (c: Candidate): RecentFood => ({
  foodId: c.food.id,
  name: c.food.nameVi,
  size: c.size,
  quantity: c.quantity,
  ...nutrientsFor(c.food, c.size, c.quantity),
  estimate: !c.food.verified,
});

/** "1 tô · 485 kcal · 29 g đạm": one serving of the chosen size, as one line. The estimate lives in the footer. */
function numbersOf(c: Candidate, hidden: boolean): string {
  const line = lineOf(c);
  return t("{serving} · {kcal} kcal · {protein} g đạm", {
    serving: t(c.food.serving),
    kcal: shown(numberVi(line.kcal), hidden),
    protein: shown(numberVi(Math.round(line.proteinG)), hidden),
  });
}

/** A "Món quen" chip's second line: "M · 485 kcal", "M × 2 · …", or "650 kcal" typed in. */
function chipDetail(chip: RecentFood, hidden: boolean): string {
  const size = chip.size
    ? `${chip.size}${chip.quantity === 1 ? "" : ` × ${numberVi(chip.quantity)}`} · `
    : "";
  return `${size}${shown(numberVi(chip.kcal), hidden)} kcal`;
}

const SEGMENT =
  "rounded-lg px-3 py-1.5 t-sub font-semibold peer-checked:bg-card peer-checked:shadow-sm dark:peer-checked:bg-fill peer-focus-visible:ring-2 peer-focus-visible:ring-ink";

/**
 * One dish on offer: a tick, and its numbers as set. Once ticked it opens S/M/L and the servings,
 * so a list of eight results stays easy to scan. Every control is 44 px.
 */
function CandidateRow({
  c,
  rowKey,
  hidden,
  onChange,
}: {
  c: Candidate;
  rowKey: string;
  hidden: boolean;
  onChange: (change: Partial<Candidate>) => void;
}) {
  const nameId = useId();
  return (
    <li className="px-4 py-2 [&+&]:border-t [&+&]:border-separator">
      {/* Named by the dish, so its S/M/L and servings read as that dish's. */}
      <fieldset aria-labelledby={nameId} className="min-w-0">
        <label className="flex min-h-11 items-start gap-3">
          {/* The real checkbox, visually hidden: the whole row is its label, and a picked row
              carries a tint checkmark on the right, as an iOS selection list. */}
          <input
            type="checkbox"
            aria-labelledby={nameId}
            checked={c.checked}
            onChange={() => onChange({ checked: !c.checked })}
            className="peer sr-only"
          />
          <span className="min-w-0 flex-1 rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
            <span id={nameId} className="block t-body">
              {c.food.nameVi}
            </span>
            <span className="block t-sub text-text-2">{numbersOf(c, hidden)}</span>
          </span>
          {c.checked && <CheckIcon className="mt-0.5 size-5 shrink-0 text-ink" />}
        </label>
        {c.checked && (
          <div className="mt-2 flex items-center justify-between gap-3">
            {/* Flex on an inner div: older Safari will not lay a fieldset out as flex. */}
            <fieldset>
              <legend className="sr-only">{t("Cỡ phần")}</legend>
              <div className="flex rounded-xl bg-fill-3 p-0.5">
                {FOOD_SIZES.map((size) => (
                  <label
                    key={size}
                    className="relative flex min-h-11 min-w-11 items-center justify-center"
                  >
                    <input
                      type="radio"
                      name={`food-size-${rowKey}`}
                      value={size}
                      checked={c.size === size}
                      onChange={() => onChange({ size })}
                      className="peer absolute inset-0 cursor-pointer opacity-0"
                    />
                    <span className={SEGMENT}>{size}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Servings quantity={c.quantity} onChange={(quantity) => onChange({ quantity })} />
          </div>
        )}
      </fieldset>
    </li>
  );
}

/**
 * A dish the store lacks, as the AI estimated it: a tick, the portion the AI assumed, and once
 * ticked its kcal and protein of one portion (to change) and the servings.
 */
function GuessRow({
  g,
  hidden,
  onChange,
}: {
  g: Guess;
  hidden: boolean;
  onChange: (change: Partial<Guess>) => void;
}) {
  const nameId = useId();
  const kcal = readKcal(g.kcal) ?? g.e.kcal;
  const protein = readGrams(g.protein) ?? g.e.proteinG;
  return (
    <li className="px-4 py-2 [&+&]:border-t [&+&]:border-separator">
      <fieldset aria-labelledby={nameId} className="min-w-0">
        <label className="flex min-h-11 items-start gap-3">
          <input
            type="checkbox"
            aria-labelledby={nameId}
            checked={g.checked}
            onChange={() => onChange({ checked: !g.checked })}
            className="peer sr-only"
          />
          <span className="min-w-0 flex-1 rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
            <span id={nameId} className="block t-body">
              {capitalized(g.e.name)}
            </span>
            <span className="block t-sub text-text-2">
              {t("AI ước tính · {portion}", { portion: g.e.portion })}
            </span>
            <span className="block t-sub text-text-2">
              {t("{kcal} kcal · {protein} g đạm", {
                kcal: shown(numberVi(kcal), hidden),
                protein: shown(numberVi(Math.round(protein)), hidden),
              })}
            </span>
          </span>
          {g.checked && <CheckIcon className="mt-0.5 size-5 shrink-0 text-ink" />}
        </label>
        {g.checked && (
          <div className="mt-2 space-y-2">
            <ServingFields
              kcal={g.kcal}
              protein={g.protein}
              valid={guessLine(g) !== null}
              hidden={hidden}
              onChange={onChange}
            />
            <div className="flex justify-end">
              <Servings
                quantity={g.quantity}
                more={guessLine({ ...g, quantity: g.quantity + FOOD_QTY.step }) !== null}
                onChange={(quantity) => onChange({ quantity })}
              />
            </div>
          </div>
        )}
      </fieldset>
    </li>
  );
}

/** "Tự nhập": a dish the list does not have, its numbers exactly as typed (a line total). */
function OwnDish({
  defaultName,
  busy,
  onAdd,
  onBack,
}: {
  defaultName: string;
  busy: boolean;
  onAdd: (line: RecentFood) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState(defaultName);
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [tried, setTried] = useState(false);
  // The kcal and protein the protein question was asked for: a second tap on them logs as typed.
  const [asked, setAsked] = useState<string | null>(null);

  const cleanName = name.normalize("NFC").trim();
  const shownName = capitalized(cleanName);
  const nameOk = cleanName.length >= 1 && cleanName.length <= 60;
  const kcalN = readKcal(kcal);
  const kcalOk = kcalN !== null && kcalN <= CUSTOM_MAX.kcal;
  const proteinN = readGrams(protein);
  const proteinOk = proteinN !== null && proteinN <= CUSTOM_MAX.grams;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!nameOk || kcalN === null || !kcalOk || proteinN === null || !proteinOk || busy) return;
    const numbers = `${kcalN}|${proteinN}`;
    if (proteinAsk(kcalN, proteinN) && asked !== numbers) return setAsked(numbers);
    onAdd({
      foodId: null,
      name: shownName,
      size: null,
      quantity: 1,
      kcal: kcalN,
      proteinG: proteinN,
      fatG: null,
      carbG: null,
      estimate: false,
    });
  }

  const errors: Record<string, string | null> = {
    "own-food-name": tried && !nameOk ? t("Nhập tên món, tối đa 60 ký tự.") : null,
    "own-food-kcal":
      tried && !kcalOk
        ? t("Nhập calo là số nguyên từ 0 đến {max}.", { max: numberVi(CUSTOM_MAX.kcal) })
        : kcalN !== null && proteinN !== null && asked === `${kcalN}|${proteinN}`
          ? proteinAsk(kcalN, proteinN)
          : null,
    "own-food-protein": tried && !proteinOk ? t("Nhập đạm từ 0 đến 300 g, hoặc để trống.") : null,
  };
  // Konsta's ListInput passes no aria props to its input: tie each error to its field here.
  useEffect(() => {
    for (const [id, error] of Object.entries(errors)) {
      const input = document.getElementById(id);
      if (!input) continue;
      if (error) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", `${id}-error`);
      } else {
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
      }
    }
  });
  /** The field's error, red under the field (Konsta's error slot), read out when it shows. */
  const errorOf = (id: string) =>
    errors[id] ? (
      <span id={`${id}-error`} role="alert">
        {errors[id]}
      </span>
    ) : undefined;
  const field = (e: { target: HTMLInputElement }) => e.target.value;
  return (
    <form noValidate onSubmit={onSubmit}>
      <h3 className="px-4 pt-2 t-head">{t("Tự nhập món")}</h3>
      <p className="px-4 pt-1 t-sub text-text-2">{t("Ghi calo và đạm của cả phần bạn ăn.")}</p>
      {/* A white card on the grey sheet, as Health's Add Data. */}
      <List strong inset colors={SHEET_LIST}>
        <ListInput
          inputId="own-food-name"
          label={<label htmlFor="own-food-name">{t("Tên món")}</label>}
          type="text"
          autoComplete="off"
          maxLength={60}
          value={name}
          error={errorOf("own-food-name")}
          onChange={(e: { target: HTMLInputElement }) => setName(field(e))}
        />
        <ListInput
          inputId="own-food-kcal"
          label={<label htmlFor="own-food-kcal">{t("Calo (kcal)")}</label>}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={kcal}
          error={errorOf("own-food-kcal")}
          onChange={(e: { target: HTMLInputElement }) => setKcal(field(e))}
        />
        <ListInput
          inputId="own-food-protein"
          label={<label htmlFor="own-food-protein">{t("Đạm (g)")}</label>}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder={t("Để trống nếu không biết")}
          value={protein}
          error={errorOf("own-food-protein")}
          onChange={(e: { target: HTMLInputElement }) => setProtein(field(e))}
        />
      </List>
      <Block className="space-y-3">
        <Button large rounded type="submit" className="min-h-11" disabled={busy}>
          {t("Thêm món")}
        </Button>
        <Button clear rounded type="button" className="min-h-11" onClick={onBack}>
          {t("Quay lại tìm món")}
        </Button>
      </Block>
    </form>
  );
}

/**
 * "Ghi bữa ăn": a Món quen chip logs in one tap; or type the meal, tick the dishes, set S/M/L and
 * servings, and add them, on today or one of the 7 days before. "Đọc món" asks AI to split the
 * sentence (online, AI on); offline the search, Món quen and Tự nhập still log, through the
 * outbox. Render only while open.
 */
export function FoodLogSheet({
  onClose,
  onNote,
}: {
  onClose: () => void;
  onNote: (note: UndoNote) => void;
}) {
  const { user } = useRouteContext({ from: "/_app" });
  const online = useOnline();
  const [hidden] = useHiddenNumbers();
  const store = useStore();
  const ready = store !== null && store !== "failed" ? store : null;
  const recent = useQuery(foodRecentQueryOptions).data?.items ?? [];
  const { add, remove } = useFoodLog();
  const inputId = useId();
  const recentId = useId();

  const [own, setOwn] = useState(false);
  const [text, setText] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [why, setWhy] = useState(false);
  // The day and "Giờ ăn": null until the user picks one, which means today and now (at the moment
  // of adding). A past day without a time takes the time shown; one that midnight has pushed off
  // the day choice's week is today again, which is what the choice then shows.
  const [picked, setDay] = useState<string | null>(null);
  const day = picked && foodDayOk(picked, localDate(new Date())) ? picked : null;
  const [time, setTime] = useState<string | null>(null);
  const [, recheck] = useReducer((n: number) => n + 1, 0);
  const eatenAt = () =>
    day || time ? atTime(day ?? localDate(new Date()), time ?? timeOf(new Date())) : new Date();
  const future = eatenAt() > new Date();
  // Bumped by each edit of the text and each read: an AI answer for older text is dropped.
  const ticket = useRef(0);

  // The search runs as the text changes, and once the dish list has loaded. Ticked dishes stay.
  useEffect(() => {
    if (ready)
      setCandidates((prev) =>
        searched(
          ready,
          text,
          prev.filter((c) => c.checked),
        ),
      );
  }, [ready, text]);

  const canRead = user.aiEnabled && online && ready !== null && text.trim() !== "" && !reading;

  async function read() {
    if (!ready) return;
    const mine = ++ticket.current;
    const typed = text.trim();
    setReading(true);
    setNote(null);
    let picks: FoodPick[];
    let estimates: FoodEstimate[] = [];
    let fallback: string | null = null;
    try {
      const answer = await parseMeal(typed);
      picks = answer.items;
      estimates = answer.estimates ?? [];
      if (answer.source === "search") fallback = FALLBACK_NOTE;
    } catch (err) {
      // Offline, late or a server error: the same answer the server gives without AI, ticked,
      // so the note always says where they came from. A failed fetch (TypeError) or a phone that
      // went offline means AI was never asked, so that note does not say AI failed.
      picks = ready.guessFoods(typed);
      fallback = !isOnline() || err instanceof TypeError ? NOT_SENT_NOTE : FALLBACK_NOTE;
    }
    if (mine !== ticket.current) return;
    setReading(false);
    setCandidates((prev) =>
      joined(
        toCandidates(ready, picks, true),
        prev.filter((c) => c.checked),
      ),
    );
    // New estimates on top, ticked; ticked ones from an earlier read stay unless named again.
    setGuesses((prev) => {
      const names = new Set(estimates.map((e) => normalizeVi(e.name)));
      return [
        ...estimates.map(guessOf),
        ...prev.filter((g) => g.checked && !names.has(normalizeVi(g.e.name))),
      ];
    });
    setNote(picks.length === 0 && estimates.length === 0 ? NOTHING_NOTE : fallback);
  }

  async function log(lines: RecentFood[]) {
    const at = eatenAt();
    // Not come yet: the field says so once the sheet renders again, which a tap past midnight
    // (the screen still drawn before it) would not do on its own.
    if (at > new Date()) return recheck();
    setBusy(true);
    setFailed(false);
    let items: FoodLogItem[];
    try {
      items = await add(lines, at);
    } catch {
      setBusy(false);
      setFailed(true);
      return;
    }
    onNote({ text: addedText(items, hidden), undo: () => remove(items) });
    onClose();
  }

  function onType(value: string) {
    ticket.current++;
    setText(value);
    setGuesses((prev) => prev.filter((g) => g.checked));
    setReading(false);
    setNote(null);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (canRead) void read();
  }

  const tickedGuesses = guesses.filter((g) => g.checked).map(guessLine);
  // A guess whose numbers cannot be logged holds the add button back until it is fixed.
  const guessLines = tickedGuesses.filter((line) => line !== null);
  const tickedLines = [...guessLines, ...candidates.filter((c) => c.checked).map(lineOf)];
  const total = tickedLines.reduce((sum, line) => sum + line.kcal, 0);
  const tickedCount = tickedGuesses.length + tickedLines.length - guessLines.length;
  // Keys stay put while a row's size changes; the same dish twice (two sizes from AI) gets #1.
  const seen = new Map<string, number>();
  const keys = candidates.map((c) => {
    const n = seen.get(c.food.id) ?? 0;
    seen.set(c.food.id, n + 1);
    return `${c.food.id}#${n}`;
  });

  return (
    <ModalSheet label={t("Ghi bữa ăn")} onClose={onClose}>
      <div className="flex max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] flex-col">
        <div className="pb-2">
          <SheetTitle onClose={onClose}>{t("Ghi bữa ăn")}</SheetTitle>
          {/* For every way in: Món quen, the list and Tự nhập. */}
          <EatenAt
            value={time ?? timeOf(new Date())}
            day={day ?? localDate(new Date())}
            future={future}
            onChange={(value) => {
              setTime(value || null);
              // A time is picked on the day shown: 23:50 picked at 23:55 stays that day's 23:50
              // when the add lands past midnight.
              if (value) setDay((d) => d ?? localDate(new Date()));
            }}
            onDay={(d) => setDay(d === localDate(new Date()) ? null : d)}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-4">
          {own ? (
            <OwnDish
              // 60 UTF-16 units as the name field counts them, but never half an emoji: a lone
              // high surrogate at the cut would be saved as "�".
              defaultName={text
                .trim()
                .slice(0, 60)
                .replace(/[\uD800-\uDBFF]$/, "")}
              busy={busy}
              onAdd={(line) => void log([line])}
              onBack={() => setOwn(false)}
            />
          ) : (
            <>
              {recent.length > 0 && (
                <section className="pt-2">
                  <h3 id={recentId} className="px-4 t-foot font-semibold text-text-2">
                    {t("Món quen")}
                  </h3>
                  <ul
                    aria-labelledby={recentId}
                    className="flex gap-2 overflow-x-auto px-4 pt-2 pb-1 [scrollbar-width:none]"
                  >
                    {recent.map((chip) => (
                      <li
                        key={`${chip.foodId ?? chip.name}|${chip.size}|${chip.quantity}|${chip.kcal}`}
                      >
                        <button
                          type="button"
                          disabled={busy}
                          className="flex min-h-11 flex-col items-start rounded-2xl bg-fill-3 px-3.5 py-2 text-left whitespace-nowrap active:scale-95 motion-safe:transition-transform"
                          onClick={() => void log([chip])}
                        >
                          <span className="t-sub font-semibold">{chip.name}</span>{" "}
                          <span className="t-foot text-text-2">{chipDetail(chip, hidden)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <form className="px-4 pt-4" onSubmit={onSubmit}>
                <label htmlFor={inputId} className="sr-only">
                  {t("Bạn đã ăn gì?")}
                </label>
                {/* A capsule on the sheet, as Health's search field; "Đọc món" is the mic inside it. */}
                <div className="flex min-h-11 items-center gap-2 rounded-full bg-fill-3 pr-1.5 pl-4">
                  <input
                    id={inputId}
                    type="text"
                    autoComplete="off"
                    enterKeyHint={user.aiEnabled ? "go" : "done"}
                    maxLength={200}
                    placeholder={t("Ví dụ: 1 tô phở bò thêm trứng")}
                    value={text}
                    onChange={(e) => onType(e.target.value)}
                    className="min-h-11 min-w-0 flex-1 bg-transparent t-body outline-none placeholder:text-text-3"
                  />
                  {/* Only once there is text: the placeholder keeps the whole width. */}
                  {user.aiEnabled && text.trim() !== "" && (
                    <button
                      type="submit"
                      aria-label={t("Đọc món")}
                      disabled={!canRead}
                      className="glass press-sink flex size-8 shrink-0 items-center justify-center rounded-full text-text-2 disabled:opacity-40 [&_svg]:size-[18px]"
                    >
                      <MicIcon />
                    </button>
                  )}
                </div>
                {user.aiEnabled && !online && (
                  <p className="mt-1 t-foot text-text-2">{t("Cần mạng để AI đọc câu")}</p>
                )}
              </form>
              <div className="px-4 pt-2 t-sub">
                {reading && <p role="status">{t("Đang đọc món…")}</p>}
                {note && <p className="rounded-xl bg-card-2 px-3 py-2">{t(note)}</p>}
                {store === "failed" && (
                  <p role="alert">{t("Không mở được danh sách món. Bạn vẫn tự nhập được.")}</p>
                )}
              </div>
              <ul
                aria-label={t("Món tìm được")}
                className="mx-4 mt-2 overflow-hidden rounded-3xl bg-sheet-card"
              >
                {guesses.map((g, i) => (
                  <GuessRow
                    key={`guess-${normalizeVi(g.e.name)}`}
                    g={g}
                    hidden={hidden}
                    onChange={(change) =>
                      setGuesses((prev) => prev.map((x, j) => (j === i ? { ...x, ...change } : x)))
                    }
                  />
                ))}
                {candidates.map((c, i) => (
                  <CandidateRow
                    key={keys[i]}
                    rowKey={keys[i] ?? String(i)}
                    c={c}
                    hidden={hidden}
                    onChange={(change) =>
                      setCandidates((prev) =>
                        prev.map((x, j) => (j === i ? { ...x, ...change } : x)),
                      )
                    }
                  />
                ))}
                {/* The way out when the list has no such dish: the last row of the same card. */}
                <li
                  className={
                    candidates.length + guesses.length > 0 ? "border-t border-separator" : ""
                  }
                >
                  <List strong inset colors={SHEET_LIST} className="m-0! rounded-none!">
                    <ListButton onClick={() => setOwn(true)}>{t("Tự nhập món…")}</ListButton>
                  </List>
                </li>
              </ul>
              {guesses.length > 0 && (
                <p className="px-4 pt-2 t-foot text-text-2">{t(GUESS_NOTE)}</p>
              )}
              {candidates.some((c) => c.quantity >= FOOD_QTY.max) && (
                <p className="px-4 pt-2 t-foot text-text-2">{t(MAX_NOTE, { n: FOOD_QTY.max })}</p>
              )}
              <p className="px-4 pt-2 t-foot text-text-2">{t(ESTIMATE_NOTE)}</p>
              <LinkRow sheet className="mt-3" onClick={() => setWhy(true)}>
                {t("Tìm hiểu thêm về số calo của món")}
              </LinkRow>
            </>
          )}
          {failed && (
            <p role="alert" className="px-4 pt-3 text-center">
              {t("Không ghi được món. Thử lại.")}
            </p>
          )}
        </div>
        {!own && tickedCount > 0 && (
          <div className="border-t border-separator bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button
              large
              rounded
              type="button"
              className="min-h-11"
              disabled={busy || guessLines.length < tickedGuesses.length}
              onClick={() => void log(tickedLines)}
            >
              {t("Thêm {n} món · {kcal} kcal", {
                n: tickedCount,
                kcal: shown(numberVi(total), hidden),
              })}
            </Button>
          </div>
        )}
      </div>
      {why && (
        <WhySheet
          reasons={[]}
          topics={["edu.nutrition.food_estimates"]}
          onClose={() => setWhy(false)}
        />
      )}
    </ModalSheet>
  );
}
