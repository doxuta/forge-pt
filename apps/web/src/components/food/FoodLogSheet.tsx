import type { Food } from "@forge/content/foods";
import {
  FOOD_QTY,
  FOOD_SIZES,
  type FoodLogItem,
  type FoodParse,
  type FoodPick,
  type FoodSize,
  nutrientsFor,
  type RecentFood,
} from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { Block, Button, List, ListInput } from "konsta/react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { foodRecentQueryOptions, useFoodLog } from "../../data/food.ts";
import { api } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { numberVi } from "../../lib/numbers.ts";
import { isOnline, useOnline } from "../../lib/online.ts";
import { CheckIcon } from "../icons.tsx";
import { ModalSheet } from "../ModalSheet.tsx";
import { addedText, type UndoNote } from "./UndoToast.tsx";

type Store = typeof import("@forge/content/foods");

/** A dish on offer in the sheet, as the user has set it. */
type Candidate = { food: Food; size: FoodSize; quantity: number; checked: boolean };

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
const NOTHING_NOTE = "Không thấy món nào khớp. Thử gõ tên khác, hoặc bấm Tự nhập.";
const ESTIMATE_NOTE =
  "Số calo của món là ước tính. Món chưa kiểm chứng có thể lệch khoảng ±35%, món đã kiểm chứng khoảng ±20%.";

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

/** "1 tô · khoảng 500 g" for one serving of the chosen size (ml for drinks); just "1 tô" under Ẩn số. */
function servingOf(c: Candidate, hidden: boolean): string {
  if (hidden) return c.food.serving;
  const amount = Math.round((c.food.grams * c.food.sizes[c.size]) / 10) * 10;
  return `${c.food.serving} · khoảng ${numberVi(amount)} ${c.food.category === "do-uong" ? "ml" : "g"}`;
}

/** "≈ 485 kcal · 29 g đạm" for the line as set. */
function numbersOf(line: RecentFood, hidden: boolean): string {
  const kcal = `${line.estimate && !hidden ? "≈ " : ""}${shown(numberVi(line.kcal), hidden)} kcal`;
  return `${kcal} · ${shown(numberVi(Math.round(line.proteinG)), hidden)} g đạm`;
}

/** A "Món quen" chip's second line: "M · ≈ 485 kcal", "M × 2 · …", or "650 kcal" typed in. */
function chipDetail(chip: RecentFood, hidden: boolean): string {
  const size = chip.size
    ? `${chip.size}${chip.quantity === 1 ? "" : ` × ${numberVi(chip.quantity)}`} · `
    : "";
  return `${size}${chip.estimate && !hidden ? "≈ " : ""}${shown(numberVi(chip.kcal), hidden)} kcal`;
}

const SEGMENT =
  "rounded-lg px-3 py-1.5 text-[15px] font-semibold peer-checked:bg-card peer-checked:shadow-sm dark:peer-checked:bg-text/25 peer-focus-visible:ring-2 peer-focus-visible:ring-ink";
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
    <li className={`mx-4 mt-2 rounded-2xl bg-card-2 p-3 ${c.checked ? "ring-2 ring-ink" : ""}`}>
      {/* Named by the dish, so its S/M/L and servings read as that dish's. */}
      <fieldset aria-labelledby={nameId} className="min-w-0">
        <label className="flex min-h-11 items-start gap-3">
          {/* A round iOS-style tick over the real checkbox; its ring is 3:1 on the card. */}
          <span className="relative mt-0.5 flex size-6 shrink-0">
            <input
              type="checkbox"
              aria-labelledby={nameId}
              checked={c.checked}
              onChange={() => onChange({ checked: !c.checked })}
              className="peer size-6 cursor-pointer appearance-none rounded-full border-2 border-text/50 checked:border-ink checked:bg-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            <CheckIcon className="pointer-events-none absolute inset-0 m-auto size-4 text-white opacity-0 peer-checked:opacity-100" />
          </span>
          <span className="min-w-0">
            <span id={nameId} className="block text-[17px] leading-[22px] font-semibold">
              {c.food.nameVi}
            </span>
            <span className="block text-[13px] leading-[18px] text-text-2">
              {servingOf(c, hidden)}
            </span>
            <span className="block text-[15px] leading-5 font-semibold">
              {numbersOf(lineOf(c), hidden)}
            </span>
          </span>
        </label>
        {c.checked && (
          <div className="mt-2 flex items-center justify-between gap-3">
            {/* Flex on an inner div: older Safari will not lay a fieldset out as flex. */}
            <fieldset>
              <legend className="sr-only">Cỡ phần</legend>
              <div className="flex rounded-xl bg-text/[0.06] p-0.5">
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
                <span
                  aria-live="polite"
                  className="min-w-8 text-center font-rounded text-[17px] font-semibold tabular-nums"
                >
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
  // "pizza hải sản" sits among "Phở bò" and "Mì Quảng gà": a dish name starts with a capital.
  const [head = "", ...tail] = cleanName;
  const shownName = head.toLocaleUpperCase("vi") + tail.join("");
  const nameOk = cleanName.length >= 1 && cleanName.length <= 60;
  // "650", "1200" or "1.200": a dot only ever groups thousands here.
  const kcalText = kcal.trim();
  const kcalN = /^(?:\d{1,4}|\d{1,2}\.\d{3})$/.test(kcalText)
    ? Number(kcalText.replace(".", ""))
    : null;
  const kcalOk = kcalN !== null && kcalN <= 3000;
  // Empty means "not known": 0 g. A decimal comma works ("30,5").
  const proteinText = protein.trim();
  const proteinN =
    proteinText === ""
      ? 0
      : /^\d{1,3}(?:[.,]\d)?$/.test(proteinText)
        ? Number(proteinText.replace(",", "."))
        : null;
  const proteinOk = proteinN !== null && proteinN <= 300;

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
      <h3 className="px-4 pt-2 text-[17px] font-semibold">Tự nhập món</h3>
      <p className="px-4 pt-1 text-[15px] text-text-2">
        Số calo và đạm là của cả phần bạn ăn, ghi đúng như bạn gõ.
      </p>
      {/* Tinted and outlined: a white list on the white sheet showed no field at all. */}
      <List strong inset outline colors={{ strongBgIos: "bg-card-2" }}>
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
          Quay lại tìm món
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
    let fallback: string | null = null;
    try {
      const answer = await parseMeal(typed);
      picks = answer.items;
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
    setNote(picks.length === 0 ? NOTHING_NOTE : fallback);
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
    setReading(false);
    setNote(null);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (canRead) void read();
  }

  const ticked = candidates.filter((c) => c.checked);
  const tickedLines = ticked.map(lineOf);
  const total = tickedLines.reduce((sum, line) => sum + line.kcal, 0);
  const approx = tickedLines.some((line) => line.estimate) && !hidden;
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
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-1">
          <h2 className="text-[22px] leading-7 font-bold">Ghi bữa ăn</h2>
          <button
            type="button"
            className="-mr-2 min-h-11 rounded-full px-2 text-[17px] text-ink"
            onClick={onClose}
          >
            Đóng
          </button>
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
                  <h3
                    id={recentId}
                    className="px-4 text-[13px] font-semibold tracking-wide text-text-2 uppercase"
                  >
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
                          className="flex min-h-11 flex-col items-start rounded-2xl bg-kcal/10 px-3.5 py-2 text-left whitespace-nowrap active:scale-95 motion-safe:transition-transform"
                          onClick={() => void log([chip])}
                        >
                          <span className="text-[15px] font-semibold">{chip.name}</span>{" "}
                          <span className="text-[13px] text-text-2">
                            {chipDetail(chip, hidden)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <form className="px-4 pt-4" onSubmit={onSubmit}>
                <label htmlFor={inputId} className="block text-[15px] font-semibold">
                  Bạn đã ăn gì?
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    id={inputId}
                    type="text"
                    autoComplete="off"
                    enterKeyHint={user.aiEnabled ? "go" : "done"}
                    maxLength={200}
                    placeholder="Ví dụ: 1 tô phở bò thêm trứng"
                    value={text}
                    onChange={(e) => onType(e.target.value)}
                    className="min-h-11 min-w-0 flex-1 rounded-xl bg-card-2 px-3 text-[17px] outline-none focus:ring-2 focus:ring-ink"
                  />
                  {/* Only once there is text: the placeholder keeps the whole width. */}
                  {user.aiEnabled && text.trim() !== "" && (
                    <Button
                      rounded
                      inline
                      type="submit"
                      className="min-h-11 shrink-0 px-4"
                      disabled={!canRead}
                    >
                      Đọc món
                    </Button>
                  )}
                </div>
                {user.aiEnabled && !online && (
                  <p className="mt-1 text-[13px] text-text-2">Cần mạng để AI đọc câu</p>
                )}
              </form>
              <div className="px-4 pt-2 text-[15px]">
                {reading && <p role="status">Đang đọc món…</p>}
                {note && <p className="rounded-xl bg-card-2 px-3 py-2">{note}</p>}
                {store === "failed" && (
                  <p role="alert">Không mở được danh sách món. Bạn vẫn có thể tự nhập.</p>
                )}
              </div>
              {candidates.length > 0 && (
                <ul aria-label="Món tìm được">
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
                </ul>
              )}
              <p className="px-4 pt-4 text-[15px]">
                Không thấy món?{" "}
                <button
                  type="button"
                  className="min-h-11 font-semibold text-ink underline"
                  onClick={() => setOwn(true)}
                >
                  Tự nhập
                </button>
              </p>
              <p className="px-4 pt-2 text-[13px] text-text-2">{ESTIMATE_NOTE}</p>
            </>
          )}
          {failed && (
            <p role="alert" className="px-4 pt-3 text-center">
              Không ghi được món. Thử lại.
            </p>
          )}
        </div>
        {!own && ticked.length > 0 && (
          <div className="border-t border-separator bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button
              large
              rounded
              type="button"
              className="min-h-11"
              disabled={busy}
              onClick={() => void log(tickedLines)}
            >
              {`Thêm ${ticked.length} món · ${approx ? "≈ " : ""}${shown(numberVi(total), hidden)} kcal`}
            </Button>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
