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
  normalizeVi,
  nutrientsFor,
  type RecentFood,
} from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { Block, Button, List, ListButton, ListInput } from "konsta/react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { foodRecentQueryOptions, useFoodLog } from "../../data/food.ts";
import { api } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { numberVi } from "../../lib/numbers.ts";
import { isOnline, useOnline } from "../../lib/online.ts";
import { CheckIcon, MicIcon } from "../icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "../ModalSheet.tsx";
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

const FALLBACK_NOTE =
  "AI chưa đọc được câu này. Đây là các món tìm theo chữ bạn gõ, kiểm tra lại trước khi thêm.";
// The request never reached the server (weak signal): the guesses are ticked, so say what they are.
const NOT_SENT_NOTE =
  "Không gửi được cho AI. Đây là các món tìm theo chữ bạn gõ, kiểm tra lại trước khi thêm.";
const NOTHING_NOTE = "Không thấy món nào khớp. Thử gõ tên khác, hoặc bấm Tự nhập món.";
const ESTIMATE_NOTE =
  "Số calo của món là ước tính. Món chưa kiểm chứng có thể lệch khoảng ±35%, món đã kiểm chứng khoảng ±20%.";
const GUESS_NOTE = "Món lạ do AI ước tính, có thể lệch nhiều. Sửa số nếu bạn biết rõ hơn.";

/** "650", "1200" or "1.200": a dot only ever groups thousands here. Null when not a number. */
function readKcal(text: string): number | null {
  const t = text.trim();
  return /^(?:\d{1,4}|\d{1,2}\.\d{3})$/.test(t) ? Number(t.replace(".", "")) : null;
}

/** Grams with an optional decimal comma ("30,5"); empty means "not known": 0 g. */
function readGrams(text: string): number | null {
  const t = text.trim();
  if (t === "") return 0;
  return /^\d{1,3}(?:[.,]\d)?$/.test(t) ? Number(t.replace(",", ".")) : null;
}

/** "pizza hải sản" sits among "Phở bò" and "Mì Quảng gà": a dish name starts with a capital. */
function capitalized(name: string): string {
  const [head = "", ...tail] = name.normalize("NFC").trim();
  return head.toLocaleUpperCase("vi") + tail.join("");
}

const guessOf = (e: FoodEstimate): Guess => ({
  e,
  quantity: 1,
  checked: true,
  kcal: String(e.kcal),
  protein: numberVi(e.proteinG),
});

/** Every size counts the same: an estimate's numbers are of the portion the AI assumed. */
const ONE_SIZE = { S: 1, M: 1, L: 1 };

/**
 * The line a guess logs: a custom entry (numbers are the line total) flagged as an estimate. The
 * AI's fat and carb stay only while kcal and protein are the AI's. Null when the numbers cannot be
 * read or the total would pass what a custom line may hold.
 */
function guessLine(g: Guess): RecentFood | null {
  const kcal = readKcal(g.kcal);
  const proteinG = readGrams(g.protein);
  if (kcal === null || proteinG === null) return null;
  const kept = kcal === g.e.kcal && proteinG === g.e.proteinG;
  const n = nutrientsFor(
    { kcal, proteinG, fatG: kept ? g.e.fatG : 0, carbG: kept ? g.e.carbG : 0, sizes: ONE_SIZE },
    "M",
    g.quantity,
  );
  if (n.kcal > CUSTOM_MAX.kcal || [n.proteinG, n.fatG, n.carbG].some((x) => x > CUSTOM_MAX.grams))
    return null;
  return {
    foodId: null,
    name: capitalized(g.e.name),
    size: null,
    quantity: g.quantity,
    kcal: n.kcal,
    proteinG: n.proteinG,
    fatG: kept ? n.fatG : null,
    carbG: kept ? n.carbG : null,
    estimate: true,
  };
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
 * or else the best dish of each part ("1 tô phở bò thêm trứng" gives phở bò and an egg). Ticked
 * dishes stay on top.
 */
function searched(store: Store, text: string, ticked: Candidate[]): Candidate[] {
  const { quantity, foods } = store.searchFoods(text);
  const found =
    foods.length > 0
      ? foods.map((food): Candidate => ({ food, size: "M", quantity, checked: false }))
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
  const kcal = `${shown(numberVi(line.kcal), hidden)} kcal`;
  return `${c.food.serving} · ${kcal} · ${shown(numberVi(Math.round(line.proteinG)), hidden)} g đạm`;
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
const STEP =
  "flex min-h-11 min-w-11 items-center justify-center rounded-full text-2xl leading-none text-ink active:bg-text/5 disabled:text-text/30";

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
              <legend className="sr-only">Cỡ phần</legend>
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
            <fieldset>
              <legend className="sr-only">Số phần</legend>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-label="Bớt nửa phần"
                  className={STEP}
                  disabled={c.quantity <= FOOD_QTY.min}
                  onClick={() => onChange({ quantity: c.quantity - FOOD_QTY.step })}
                >
                  −
                </button>
                <span aria-live="polite" className="min-w-8 text-center t-head tabular-nums">
                  {numberVi(c.quantity)}
                </span>
                <button
                  type="button"
                  aria-label="Thêm nửa phần"
                  className={STEP}
                  disabled={c.quantity >= FOOD_QTY.max}
                  onClick={() => onChange({ quantity: c.quantity + FOOD_QTY.step })}
                >
                  +
                </button>
              </div>
            </fieldset>
          </div>
        )}
      </fieldset>
    </li>
  );
}

const GUESS_FIELD =
  "mt-1 block min-h-11 w-full rounded-xl bg-fill-3 px-3 t-body text-text outline-none focus-visible:ring-2 focus-visible:ring-ink";

/**
 * A dish the store lacks, as the AI estimated it: a tick, the portion the AI assumed, and once
 * ticked its kcal and protein of one portion (to change) and the servings. Under Ẩn số the fields
 * stay closed: they would show the numbers.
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
  const errorId = useId();
  const valid = guessLine(g) !== null;
  const more = guessLine({ ...g, quantity: g.quantity + FOOD_QTY.step }) !== null;
  const kcal = readKcal(g.kcal) ?? g.e.kcal;
  const protein = readGrams(g.protein) ?? g.e.proteinG;
  const invalid = valid ? {} : { "aria-invalid": true, "aria-describedby": errorId };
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
            <span className="block t-sub text-text-2">{`AI ước tính · ${g.e.portion}`}</span>
            <span className="block t-sub text-text-2">
              {`${shown(numberVi(kcal), hidden)} kcal · ${shown(numberVi(Math.round(protein)), hidden)} g đạm`}
            </span>
          </span>
          {g.checked && <CheckIcon className="mt-0.5 size-5 shrink-0 text-ink" />}
        </label>
        {g.checked && (
          <div className="mt-2 space-y-2">
            {!hidden && (
              <div className="flex gap-3">
                <label className="min-w-0 flex-1 t-foot text-text-2">
                  Calo mỗi phần (kcal)
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={g.kcal}
                    onChange={(e) => onChange({ kcal: e.target.value })}
                    className={GUESS_FIELD}
                    {...invalid}
                  />
                </label>
                <label className="min-w-0 flex-1 t-foot text-text-2">
                  Đạm mỗi phần (g)
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={g.protein}
                    onChange={(e) => onChange({ protein: e.target.value })}
                    className={GUESS_FIELD}
                    {...invalid}
                  />
                </label>
              </div>
            )}
            {!valid && (
              <p id={errorId} role="alert" className="t-foot">
                {`Sửa lại số: calo là số nguyên, đạm tính bằng gam, cả phần không quá ${numberVi(CUSTOM_MAX.kcal)} kcal và ${CUSTOM_MAX.grams} g.`}
              </p>
            )}
            <fieldset className="flex justify-end">
              <legend className="sr-only">Số phần</legend>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-label="Bớt nửa phần"
                  className={STEP}
                  disabled={g.quantity <= FOOD_QTY.min}
                  onClick={() => onChange({ quantity: g.quantity - FOOD_QTY.step })}
                >
                  −
                </button>
                <span aria-live="polite" className="min-w-8 text-center t-head tabular-nums">
                  {numberVi(g.quantity)}
                </span>
                <button
                  type="button"
                  aria-label="Thêm nửa phần"
                  className={STEP}
                  disabled={g.quantity >= FOOD_QTY.max || !more}
                  onClick={() => onChange({ quantity: g.quantity + FOOD_QTY.step })}
                >
                  +
                </button>
              </div>
            </fieldset>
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
    "own-food-name": tried && !nameOk ? "Nhập tên món, tối đa 60 ký tự." : null,
    "own-food-kcal": tried && !kcalOk ? "Nhập calo là số nguyên từ 0 đến 3.000." : null,
    "own-food-protein": tried && !proteinOk ? "Nhập đạm từ 0 đến 300 g, hoặc để trống." : null,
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
      <h3 className="px-4 pt-2 t-head">Tự nhập món</h3>
      <p className="px-4 pt-1 t-sub text-text-2">
        Số calo và đạm là của cả phần bạn ăn, ghi đúng như bạn gõ.
      </p>
      {/* A white card on the grey sheet, as Health's Add Data. */}
      <List strong inset colors={SHEET_LIST}>
        <ListInput
          inputId="own-food-name"
          label={<label htmlFor="own-food-name">Tên món</label>}
          type="text"
          autoComplete="off"
          maxLength={60}
          value={name}
          error={errorOf("own-food-name")}
          onChange={(e: { target: HTMLInputElement }) => setName(field(e))}
        />
        <ListInput
          inputId="own-food-kcal"
          label={<label htmlFor="own-food-kcal">Calo (kcal)</label>}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={kcal}
          error={errorOf("own-food-kcal")}
          onChange={(e: { target: HTMLInputElement }) => setKcal(field(e))}
        />
        <ListInput
          inputId="own-food-protein"
          label={<label htmlFor="own-food-protein">Đạm (g)</label>}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Để trống nếu không biết"
          value={protein}
          error={errorOf("own-food-protein")}
          onChange={(e: { target: HTMLInputElement }) => setProtein(field(e))}
        />
      </List>
      <Block className="space-y-3">
        <Button large rounded type="submit" className="min-h-11" disabled={busy}>
          Thêm món
        </Button>
        <Button clear rounded type="button" className="min-h-11" onClick={onBack}>
          Về ô tìm món
        </Button>
      </Block>
    </form>
  );
}

/**
 * "Ghi bữa ăn": a Món quen chip logs in one tap; or type the meal, tick the dishes, set S/M/L and
 * servings, and add them. "Đọc món" asks AI to split the sentence (online, AI on); offline the
 * search, Món quen and Tự nhập still log, through the outbox. Render only while open.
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
    setBusy(true);
    setFailed(false);
    let items: FoodLogItem[];
    try {
      items = await add(lines);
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
    <ModalSheet label="Ghi bữa ăn" onClose={onClose}>
      <div className="flex max-h-[85vh] flex-col">
        <div className="pb-2">
          <SheetTitle onClose={onClose}>Ghi bữa ăn</SheetTitle>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-4">
          {own ? (
            <OwnDish
              defaultName={text.trim().slice(0, 60)}
              busy={busy}
              onAdd={(line) => void log([line])}
              onBack={() => setOwn(false)}
            />
          ) : (
            <>
              {recent.length > 0 && (
                <section className="pt-2">
                  <h3 id={recentId} className="px-4 t-foot font-semibold text-text-2">
                    Món quen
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
                  Bạn đã ăn gì?
                </label>
                {/* A capsule on the sheet, as Health's search field; "Đọc món" is the mic inside it. */}
                <div className="flex min-h-11 items-center gap-2 rounded-full bg-fill-3 pr-1.5 pl-4">
                  <input
                    id={inputId}
                    type="text"
                    autoComplete="off"
                    enterKeyHint={user.aiEnabled ? "go" : "done"}
                    maxLength={200}
                    placeholder="Ví dụ: 1 tô phở bò thêm trứng"
                    value={text}
                    onChange={(e) => onType(e.target.value)}
                    className="min-h-11 min-w-0 flex-1 bg-transparent t-body outline-none placeholder:text-text-3"
                  />
                  {/* Only once there is text: the placeholder keeps the whole width. */}
                  {user.aiEnabled && text.trim() !== "" && (
                    <button
                      type="submit"
                      aria-label="Đọc món"
                      disabled={!canRead}
                      className="glass flex size-8 shrink-0 items-center justify-center rounded-full text-text-2 disabled:opacity-40 [&_svg]:size-[18px]"
                    >
                      <MicIcon />
                    </button>
                  )}
                </div>
                {user.aiEnabled && !online && (
                  <p className="mt-1 t-foot text-text-2">Cần mạng để AI đọc câu</p>
                )}
              </form>
              <div className="px-4 pt-2 t-sub">
                {reading && <p role="status">Đang đọc món…</p>}
                {note && <p className="rounded-xl bg-card-2 px-3 py-2">{note}</p>}
                {store === "failed" && (
                  <p role="alert">Không mở được danh sách món. Bạn vẫn có thể tự nhập.</p>
                )}
              </div>
              <ul
                aria-label="Món tìm được"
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
                    <ListButton onClick={() => setOwn(true)}>Tự nhập món…</ListButton>
                  </List>
                </li>
              </ul>
              {guesses.length > 0 && <p className="px-4 pt-2 t-foot text-text-2">{GUESS_NOTE}</p>}
              <p className="px-4 pt-2 t-foot text-text-2">{ESTIMATE_NOTE}</p>
            </>
          )}
          {failed && (
            <p role="alert" className="px-4 pt-3 text-center">
              Không ghi được món. Thử lại.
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
              {`Thêm ${tickedCount} món · ${shown(numberVi(total), hidden)} kcal`}
            </Button>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
