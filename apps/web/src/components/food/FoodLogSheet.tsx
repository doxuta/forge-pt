import type { Food, FoodCategory } from "@forge/content/foods";
import {
  addDays,
  CUSTOM_MAX,
  FOOD_QTY,
  type FoodEstimate,
  type FoodLogItem,
  type FoodParse,
  type FoodPick,
  type FoodSize,
  foodDayAt,
  foodDayOk,
  foodLate,
  foodTimeOn,
  localDate,
  normalizeVi,
  nutrientsFor,
  type RecentFood,
} from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { Block, Button, List, ListButton, ListInput } from "konsta/react";
import { type FormEvent, useEffect, useId, useReducer, useRef, useState } from "react";
import {
  anyRefused,
  atTime,
  foodMineQueryOptions,
  foodRecentQueryOptions,
  foodShownDay,
  useFoodLog,
} from "../../data/food.ts";
import { downscalePhoto } from "../../data/inbody.ts";
import { api } from "../../lib/api.ts";
import { CHOICE } from "../../lib/classes.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { lang, t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import { isOnline, useOnline } from "../../lib/online.ts";
import { CheckIcon } from "../icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "../ModalSheet.tsx";
import { LinkRow } from "../ui.tsx";
import { WhySheet } from "../WhySheet.tsx";
import {
  capitalized,
  dayInSentence,
  EatenAt,
  perServing,
  proteinAsk,
  proteinNotGiven,
  readGrams,
  readKcal,
  round1,
  type Serving,
  ServingFields,
  Servings,
  SizeChoice,
  servingsTotal,
} from "./fields.tsx";
import { addedText, type UndoNote } from "./UndoToast.tsx";

type Store = typeof import("@forge/content/foods");

/** A dish on offer in the sheet, as the user has set it. */
type Candidate = { food: Food; size: FoodSize; quantity: number; checked: boolean };

/** One portion of a dish the store lacks: as the AI estimated it, or as he logged it before. */
type Portion = Serving & { name: string } & Partial<
    Pick<FoodEstimate, "portion" | "parts" | "flagged">
  >;

/**
 * A dish logged as a custom line: an AI estimate from "Đọc món" (read) or "Tìm bằng AI" (dish), or
 * one of his own dishes (mine, "Món của bạn"). kcal and protein of one portion of `size`, as typed.
 */
type Guess = {
  e: Portion;
  from: "read" | "dish" | "mine";
  estimate: boolean;
  size: FoodSize;
  quantity: number;
  checked: boolean;
  kcal: string;
  protein: string;
};

// Spec §5.7: the chip label of each group, Vietnamese keys for t(). Here, not in
// @forge/content/foods: importing anything from there would put the whole dish list in Hôm nay's
// chunk (test/food-chunk.test.ts holds every import of it to `import type`).
const GROUPS = {
  "bun-pho-mi": "Bún, phở, mì",
  com: "Cơm",
  "mon-man": "Món mặn",
  "hai-san": "Hải sản",
  canh: "Canh, súp",
  "rau-dua": "Rau, gỏi, dưa",
  "banh-xoi-chao": "Bánh mì, xôi, cháo",
  "che-an-vat": "Chè, ăn vặt",
  "trai-cay": "Trái cây",
  "do-uong": "Đồ uống",
  "lau-nhau": "Lẩu, nướng, nhậu",
  "thuc-an-nhanh": "Đồ ăn nhanh",
  "dong-goi": "Đóng gói",
  "gia-vi": "Gia vị, topping",
  "nguyen-lieu": "Nguyên liệu sống",
  gym: "Gym",
  them: "Món thêm",
} satisfies Record<FoodCategory, string>;

/** Unticked rows a list shows before "Xem thêm", and how many more each tap shows. */
const PAGE = 12;
/** "Món của bạn" rows a search shows at most. */
const MINE_ROWS = 5;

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

/** The dish list once loaded; `wanted` false never asks for it (a logged dish that is not from it). */
export function useStore(wanted = true): Store | "failed" | null {
  const [store, setStore] = useState<Store | "failed" | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    loadStore().then(
      (s) => live && setStore(s),
      () => live && setStore("failed"),
    );
    return () => {
      live = false;
    };
  }, [wanted]);
  return store;
}

/**
 * The server gives AI 12 s to read a meal ("Đọc món") and 20 s to find one dish ("Tìm bằng AI"),
 * repairs included, and answers anyway once they are up: the phone waits a little longer.
 */
const PARSE_TIMEOUT_MS = { read: 15_000, dish: 25_000 } as const;

/** A meal needs no more than this on its long side for its dishes to be told apart. */
const PHOTO_SIDE = 1024;
// The server gives the AI 15 s to look at the photo.
const PHOTO_TIMEOUT_MS = 20_000;

/** POST /api/food/photo: the dishes the photo shows, as a sentence he could have typed. */
const seeMeal = async (file: Blob) =>
  (
    await api<{ text: string }>("/api/food/photo", {
      method: "POST",
      body: JSON.stringify({ image: await downscalePhoto(file, PHOTO_SIDE) }),
      signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS),
    })
  ).text;

const parseFood = (text: string, mode: "read" | "dish") =>
  api<FoodParse>("/api/food/parse", {
    method: "POST",
    // lang: the AI writes the portion and its parts in the language they are read in.
    body: JSON.stringify({ text, mode, lang: lang() }),
    signal: AbortSignal.timeout(PARSE_TIMEOUT_MS[mode]),
  });

// The notes are Vietnamese keys, translated where they show (t() reads the language when called).
// The server answers "search" both when AI did not match and when it was never reached (resting,
// down, too slow), so the note is true for both: AI did not read it, not "did not understand".
const FALLBACK_NOTE =
  "AI chưa đọc được câu này. Đây là các món tìm theo chữ bạn gõ, xem lại trước khi thêm.";
// The request never reached the server (weak signal): the guesses are ticked, so say what they are.
const NOT_SENT_NOTE =
  "Không gửi được cho AI. Đây là các món tìm theo chữ bạn gõ, xem lại trước khi thêm.";
// A photo's dishes come unticked: the AI guessed them from a picture, portions and all.
const PHOTO_NOTE =
  "AI đoán món từ ảnh nên dễ nhầm món và cỡ phần. Sửa câu ở trên nếu sai, rồi chọn những dòng đúng.";
const PHOTO_EMPTY_NOTE = "AI không thấy món ăn nào trong ảnh. Chụp lại gần hơn, hoặc gõ tên món.";
const PHOTO_FAILED_NOTE = "AI chưa xem được ảnh lúc này. Thử lại sau, hoặc gõ tên món.";
const NOTHING_NOTE = "Không thấy món nào khớp. Thử tên khác, hoặc bấm Tự nhập món.";
// The error ranges behind it live in the library card edu.nutrition.food_estimates.
const ESTIMATE_NOTE = "Số calo của món là ước tính.";
// Spec §5.4: no confidence the model gives itself, no range; what the numbers are, and what to do.
const GUESS_NOTE =
  "Số của AI tính theo phần quán bình thường, có thể lệch nhiều, nhất là dầu mỡ và cỡ phần. Biết rõ hơn thì sửa số.";
// The server shows an estimate it doubts unticked: its energy 15-25 % off its macros, or far from
// store dishes like it. One note true of both.
const FLAG_NOTE = "Số này có thể chưa đúng. Xem lại rồi hãy thêm.";
// "Tìm bằng AI" never falls back to a text search: the list above it already is one.
const DISH_NOT_SENT_NOTE = "Không gửi được cho AI. Kiểm tra mạng rồi thử lại.";
const DISH_FAILED_NOTE = "AI chưa trả lời được lúc này. Thử lại sau, hoặc bấm Tự nhập món.";
// A line holds at most FOOD_QTY.max servings, and a bigger amount (typed, or read by AI) is cut to
// it: say so, so 12 egg whites do not quietly become 10.
const MAX_NOTE =
  "Mỗi dòng tối đa {n} phần. Ăn nhiều hơn thì thêm dòng này, rồi ghi phần còn lại thêm một lần nữa.";

// The store's own S and L (214 of its 221 dishes): the AI's portion is a normal shop one, as M.
const GUESS_SIZES: Record<FoodSize, number> = { S: 0.7, M: 1, L: 1.4 };

/** One portion of `size`, rounded as a logged line holds it (whole kcal, grams to 0,1). */
function sized(e: Portion, size: FoodSize): Serving {
  const f = GUESS_SIZES[size];
  const by = (x: number | null) => (x === null ? null : round1(x * f));
  return {
    kcal: Math.round(e.kcal * f),
    proteinG: round1(e.proteinG * f),
    fatG: by(e.fatG),
    carbG: by(e.carbG),
  };
}

/**
 * A guess at `size`, its fields set to that size's numbers. A custom line has no size (the outbox
 * takes none), so the size lives in the numbers; fat and carb follow while the fields do.
 */
function atSize(g: Omit<Guess, "kcal" | "protein">, size: FoodSize): Guess {
  const n = sized(g.e, size);
  return { ...g, size, kcal: String(n.kcal), protein: numberVi(n.proteinG) };
}

/** An AI estimate: ticked when "Đọc món" read it and the server did not doubt it (spec §5.4). */
const guessOf = (e: FoodEstimate, from: "read" | "dish"): Guess =>
  atSize(
    {
      e,
      from,
      estimate: true,
      size: "M",
      quantity: e.quantity ?? 1,
      checked: from === "read" && !e.flagged,
    },
    "M",
  );

/** One of his own dishes, as he last logged it: its servings, the numbers of one. */
const mineOf = (line: RecentFood): Guess =>
  atSize(
    {
      e: { name: line.name, ...perServing(line) },
      from: "mine",
      estimate: line.estimate,
      size: "M",
      quantity: line.quantity,
      checked: false,
    },
    "M",
  );

/** Lowercase with its marks: Bánh bò and Bánh bơ are two rows. */
const nameKey = (name: string) => name.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const keyOf = (g: Guess) => `${g.from}|${nameKey(g.e.name)}`;

/**
 * His own dishes holding every typed word at the start of one of theirs. ponytail: no ranking and
 * no typo, at most MINE_ROWS; the store's search if he ever has hundreds.
 */
function mineFound(lines: readonly RecentFood[], text: string): RecentFood[] {
  const words = (s: string) =>
    normalizeVi(s)
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  const typed = words(text);
  if (typed.length === 0) return [];
  return lines
    .filter((line) => {
      const name = words(line.name);
      return typed.every((w) => name.some((n) => n.startsWith(w)));
    })
    .slice(0, MINE_ROWS);
}

/**
 * The line a guess logs: a custom entry (numbers are the line total), an estimate unless it is his
 * own typed dish. Null while its numbers cannot be logged.
 */
function guessLine(g: Guess): RecentFood | null {
  const total = servingsTotal(sized(g.e, g.size), g.kcal, g.protein, g.quantity);
  return (
    total && {
      foodId: null,
      name: capitalized(g.e.name),
      size: null,
      quantity: g.quantity,
      ...total,
      estimate: g.estimate,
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
 * weight is each dish's own servings. With nothing typed, the dishes of the group picked, in store
 * order. Ticked dishes stay on top.
 */
function searched(
  store: Store,
  text: string,
  ticked: Candidate[],
  group: FoodCategory | null,
): Candidate[] {
  if (text.trim() === "" && group)
    return joined(
      ticked,
      store.foods
        .filter((food) => food.category === group)
        .map((food) => ({ food, size: "M", quantity: 1, checked: false })),
    );
  // Every match: the list shows PAGE of them, then "Xem thêm".
  const { quantity, foods, grams } = store.searchFoods(text, Number.POSITIVE_INFINITY);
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

/**
 * One dish on offer: a tick, and its numbers as set. Once ticked it opens S/M/L and the servings,
 * so a list of eight results stays easy to scan. Every control is 44 px.
 */
function CandidateRow({
  c,
  hidden,
  onChange,
}: {
  c: Candidate;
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
            <SizeChoice size={c.size} onChange={(size) => onChange({ size })} />
            <Servings quantity={c.quantity} onChange={(quantity) => onChange({ quantity })} />
          </div>
        )}
      </fieldset>
    </li>
  );
}

/**
 * A dish the store lacks, as the AI estimated it or as he logged it before: a tick, where it comes
 * from (the AI's portion and parts, or "Món của bạn"), and once ticked S/M/L for an AI estimate,
 * its kcal and protein of one portion (to change) and the servings.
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
  const base = sized(g.e, g.size);
  const kcal = readKcal(g.kcal) ?? base.kcal;
  const protein = readGrams(g.protein) ?? base.proteinG;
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
              {g.from === "mine"
                ? t("Món của bạn")
                : g.e.portion
                  ? t("AI ước tính · {portion}", { portion: g.e.portion })
                  : t("AI ước tính")}
            </span>
            <span className="block t-sub text-text-2">
              {proteinNotGiven({ estimate: g.estimate, proteinG: protein })
                ? t("{kcal} kcal · chưa nhập đạm", { kcal: shown(numberVi(kcal), hidden) })
                : t("{kcal} kcal · {protein} g đạm", {
                    kcal: shown(numberVi(kcal), hidden),
                    protein: shown(numberVi(Math.round(protein)), hidden),
                  })}
            </span>
            {/* The parts' grams stay under Ẩn số, as the portion's do: they say how much, not
                how many calories. */}
            {g.e.parts && (
              <span className="block t-foot text-text-2">
                {g.e.parts.map((p) => `${p.n} ${numberVi(p.g)} g`).join(" · ")}
              </span>
            )}
            {g.e.flagged && <span className="block t-foot text-text-2">{t(FLAG_NOTE)}</span>}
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
            <div className="flex items-center justify-between gap-3">
              {/* His own dish is one portion as he logged it: no shop size to scale. */}
              {g.from === "mine" ? (
                <span />
              ) : (
                <SizeChoice
                  size={g.size}
                  off={(size) => guessLine(atSize(g, size)) === null}
                  onChange={(size) => onChange(atSize(g, size))}
                />
              )}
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
  also,
  busy,
  onAdd,
  onBack,
}: {
  defaultName: string;
  /** Dishes ticked in the list, logged with this one. */
  also: number;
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
          {also > 0 ? t("Thêm món này và {n} món đã chọn", { n: also }) : t("Thêm món")}
        </Button>
        <Button clear rounded type="button" className="min-h-11" onClick={onBack}>
          {t("Quay lại tìm món")}
        </Button>
      </Block>
    </form>
  );
}

/**
 * "Ghi bữa ăn": a Món quen chip logs in one tap; or type the meal (or pick a group), tick the
 * dishes, set S/M/L and servings, and add them, on today or one of the 7 days before. "Đọc món"
 * asks AI to split the sentence, "Tìm bằng AI" to estimate one dish the list lacks (online, AI
 * on); offline the search, Món quen, Món của bạn and Tự nhập still log, through the outbox.
 * Render only while open.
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
  // Kept as the query's own array: an effect below runs when it changes.
  const mine = useQuery(foodMineQueryOptions).data?.items;
  const { add, remove } = useFoodLog();
  const inputId = useId();
  const recentId = useId();
  const groupsId = useId();

  const [own, setOwn] = useState(false);
  const [text, setText] = useState("");
  const [group, setGroup] = useState<FoodCategory | null>(null);
  const [page, setPage] = useState(PAGE);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [reading, setReading] = useState<"read" | "dish" | "photo" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [dishNote, setDishNote] = useState<string | null>(null);
  // The text "Tìm bằng AI" last answered: asking again for it would only spend a call.
  const [asked, setAsked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [why, setWhy] = useState(false);
  // The day and "Giờ ăn": null until one is picked, which means today and now (at the moment of
  // adding). The sheet opens on the day Bữa ăn's card shows, or, in the small hours, on yesterday:
  // dinner written down after midnight (`late`, as it was on opening: 04:00 passing with the
  // sheet open changes nothing he sees). A past day without a time takes the time shown; one that
  // midnight has pushed off the day choice's week is today again, which the choice then shows.
  const [late] = useState(() => foodLate(new Date()));
  const [picked, setDay] = useState<string | null>(() => {
    const now = new Date();
    const start = foodShownDay() ?? foodDayAt(now);
    return start === localDate(now) ? null : start;
  });
  const day = picked && foodDayOk(picked, localDate(new Date())) ? picked : null;
  const [time, setTime] = useState<string | null>(null);
  const [, recheck] = useReducer((n: number) => n + 1, 0);
  const shownTime = () => time ?? foodTimeOn(day ?? localDate(new Date()), new Date(), late);
  const eatenAt = () =>
    day || time ? atTime(day ?? localDate(new Date()), shownTime()) : new Date();
  const future = eatenAt() > new Date();
  // Bumped by each edit of the text and each AI call: an answer for older text is dropped. The
  // request itself still runs (and still counts against the day's calls).
  const ticket = useRef(0);

  // The search runs as the text or the group changes, and once the dish list has loaded. Ticked
  // dishes stay.
  useEffect(() => {
    if (ready)
      setCandidates((prev) =>
        searched(
          ready,
          text,
          prev.filter((c) => c.checked),
          group,
        ),
      );
  }, [ready, text, group]);

  // His own dishes matching the text, on the device: no AI. Ticked ones stay.
  useEffect(() => {
    const found = mineFound(mine ?? [], text).map(mineOf);
    setGuesses((prev) => {
      const kept = prev.filter((g) => g.from !== "mine" || g.checked);
      const have = new Set(kept.map(keyOf));
      return [...kept, ...found.filter((g) => !have.has(keyOf(g)))];
    });
  }, [mine, text]);

  const typed = text.trim();
  const canRead = user.aiEnabled && online && ready !== null && typed !== "" && !reading;
  // Spec §5.4: three letters or more ("1 tô" is two), and not a whole label of the store or of
  // his own dishes, which the list already shows with its numbers.
  const canFind =
    user.aiEnabled &&
    online &&
    ready !== null &&
    (typed.match(/\p{L}/gu) ?? []).length >= 3 &&
    !ready.dishNamed(typed) &&
    !(mine ?? []).some((line) => ready.sameName(typed, line.name)) &&
    !reading &&
    asked !== typed;

  /**
   * "Đọc món": the sentence read into dishes, ticked. `photo`: the sentence the AI made of a
   * photo, its dishes left unticked for him to choose.
   */
  async function read(sentence = typed, photo = false) {
    if (!ready) return;
    const call = ++ticket.current;
    setReading("read");
    setNote(null);
    let picks: FoodPick[];
    let estimates: FoodEstimate[] = [];
    let fallback: string | null = photo ? PHOTO_NOTE : null;
    try {
      const answer = await parseFood(sentence, "read");
      picks = answer.items;
      estimates = answer.estimates ?? [];
      if (answer.source === "search") fallback = FALLBACK_NOTE;
    } catch (err) {
      // Offline, late or a server error: the same answer the server gives without AI, ticked,
      // so the note always says where they came from. A failed fetch (TypeError) or a phone that
      // went offline means AI was never asked, so that note does not say AI failed.
      picks = ready.guessFoods(sentence);
      fallback = !isOnline() || err instanceof TypeError ? NOT_SENT_NOTE : FALLBACK_NOTE;
    }
    if (call !== ticket.current) return;
    setReading(null);
    setCandidates((prev) =>
      joined(
        toCandidates(ready, picks, !photo),
        prev.filter((c) => c.checked),
      ),
    );
    // New estimates on top. An earlier read's ticked ones stay unless named again; his own dishes
    // and a ticked Tìm bằng AI answer stay as they are, and an estimate named like one he ticked
    // there comes unticked: his number is never swapped for the AI's, nor counted twice.
    setGuesses((prev) => {
      const names = new Set(estimates.map((e) => nameKey(e.name)));
      const chosen = new Set(
        prev.filter((g) => g.checked && g.from !== "read").map((g) => nameKey(g.e.name)),
      );
      return [
        ...estimates.map((e) => {
          const g = guessOf(e, "read");
          return photo || chosen.has(nameKey(e.name)) ? { ...g, checked: false } : g;
        }),
        ...prev.filter(
          (g) =>
            g.from === "mine" ||
            (g.checked && (g.from !== "read" || !names.has(nameKey(g.e.name)))),
        ),
      ];
    });
    setNote(picks.length === 0 && estimates.length === 0 ? NOTHING_NOTE : fallback);
  }

  /**
   * "Chụp ảnh bữa ăn": the AI names what the photo shows, the sentence goes in the text field for
   * him to correct, and is read like a typed one with nothing ticked.
   */
  async function onPhoto(file: File | undefined) {
    if (!file || !ready) return;
    const call = ++ticket.current;
    setReading("photo");
    setNote(null);
    let sentence: string;
    try {
      sentence = await seeMeal(file);
    } catch {
      if (call !== ticket.current) return;
      setReading(null);
      setNote(PHOTO_FAILED_NOTE);
      return;
    }
    if (call !== ticket.current) return;
    if (!sentence) {
      setReading(null);
      setNote(PHOTO_EMPTY_NOTE);
      return;
    }
    onType(sentence);
    await read(sentence, true);
  }

  /** "Tìm bằng AI": one dish by its name, the AI's candidates added unticked (spec §5.4). */
  async function find() {
    if (!ready) return;
    const call = ++ticket.current;
    setReading("dish");
    setDishNote(null);
    let answer: FoodParse;
    try {
      answer = await parseFood(typed, "dish");
    } catch (err) {
      if (call !== ticket.current) return;
      setReading(null);
      setDishNote(!isOnline() || err instanceof TypeError ? DISH_NOT_SENT_NOTE : DISH_FAILED_NOTE);
      return;
    }
    if (call !== ticket.current) return;
    setReading(null);
    // AI off, resting, out of time or out of the day's calls: nothing was read.
    if (answer.source === "search") return setDishNote(DISH_FAILED_NOTE);
    setAsked(typed);
    const { items } = answer;
    const estimates = answer.estimates ?? [];
    // Never in place of the list, and nothing ticked: he asked, he picks.
    setCandidates((prev) => {
      const ticked = prev.filter((c) => c.checked);
      return joined(joined(ticked, toCandidates(ready, items, false)), prev);
    });
    setGuesses((prev) => {
      const have = new Set(prev.map(keyOf));
      const found = estimates.map((e) => guessOf(e, "dish"));
      return [...prev, ...found.filter((g) => !have.has(keyOf(g)))];
    });
    if (items.length === 0 && estimates.length === 0) setDishNote(NOTHING_NOTE);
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
    // The flush can come back first with a refusal, which Bữa ăn's card has then just said: no
    // "Đã thêm" over it. A refusal that comes later replaces this note.
    if (!(await anyRefused(items).catch(() => false))) {
      const today = localDate(new Date());
      const on = localDate(at);
      onNote({
        text: addedText(items, hidden, on === today ? undefined : dayInSentence(on, today)),
        undo: () => remove(items),
      });
    }
    onClose();
  }

  function onType(value: string) {
    ticket.current++;
    setText(value);
    // The Tìm bằng AI answer stays while the text is the one asked ("bánh căn " with a space an
    // iOS suggestion adds); once it goes, he may ask again.
    const same = value.trim() === asked;
    if (!same) setAsked(null);
    setGuesses((prev) => prev.filter((g) => g.checked || (same && g.from === "dish")));
    setReading(null);
    setNote(null);
    setDishNote(null);
    setPage(PAGE);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (canRead) void read();
  }

  const tickedGuesses = guesses.filter((g) => g.checked).map(guessLine);
  // A guess whose numbers cannot be logged holds every add back until it is fixed: none may be
  // dropped on the way.
  const guessLines = tickedGuesses.filter((line) => line !== null);
  const held = guessLines.length < tickedGuesses.length;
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
  // Every ticked row, and the first `page` of the rest: a ticked row is never out of sight.
  let left = page;
  const shownRows = candidates.flatMap((c, i) => (c.checked || left-- > 0 ? [i] : []));
  const groups = ready
    ? (Object.keys(GROUPS) as FoodCategory[]).filter((id) =>
        // ponytail: a group with no dish yet (F2 fills them) is left out.
        ready.foods.some((food) => food.category === id),
      )
    : [];

  const guessRow = (g: Guess) => (
    <GuessRow
      key={keyOf(g)}
      g={g}
      hidden={hidden}
      onChange={(change) =>
        setGuesses((prev) => prev.map((x) => (x === g ? { ...x, ...change } : x)))
      }
    />
  );

  return (
    <ModalSheet label={t("Ghi bữa ăn")} onClose={onClose}>
      <div className="flex max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] flex-col">
        <div className="pb-2">
          <SheetTitle onClose={onClose}>{t("Ghi bữa ăn")}</SheetTitle>
          {/* For every way in: Món quen, the list and Tự nhập. */}
          <EatenAt
            value={shownTime()}
            day={day ?? localDate(new Date())}
            future={future}
            note={
              late && time === null && day === addDays(localDate(new Date()), -1)
                ? t("Đã qua nửa đêm nên Forge ghi cho tối hôm qua.")
                : null
            }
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
              also={tickedCount}
              busy={busy || held}
              // With what is ticked in the list: leaving it behind would lose it unsaid.
              onAdd={(line) => void log([...tickedLines, line])}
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
                        key={`${chip.foodId ?? chip.name}|${chip.size}|${chip.quantity}|${chip.kcal}|${chip.proteinG}`}
                      >
                        <button
                          type="button"
                          disabled={busy || held}
                          className="flex min-h-11 flex-col items-start rounded-2xl bg-fill-3 px-3.5 py-2 text-left whitespace-nowrap active:scale-95 motion-safe:transition-transform"
                          // One tap logs it, with whatever is ticked below.
                          onClick={() => void log([...tickedLines, chip])}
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
                {/* A capsule on the sheet, as Health's search field; "Đọc món" sits inside it,
                    in words: an icon alone hid that AI reads the sentence. */}
                <div className="flex min-h-11 items-center gap-2 rounded-full bg-fill-3 pr-1 pl-4">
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
                  {user.aiEnabled && (
                    <button
                      type="submit"
                      disabled={!canRead}
                      className="press-sink flex min-h-11 shrink-0 items-center rounded-full px-3 t-sub font-semibold text-ink disabled:text-text-3"
                    >
                      {t("Đọc món")}
                    </button>
                  )}
                </div>
                {user.aiEnabled && !online && (
                  <p className="mt-1 t-foot text-text-2">{t("Cần mạng để AI đọc câu")}</p>
                )}
                {user.aiEnabled && online && (
                  // In words, as "Đọc món" is: a camera glyph alone would not say AI reads it.
                  // No `capture`: iOS then offers the camera and the photo library both.
                  <label
                    className={`press-dim mt-2 flex min-h-11 items-center justify-center rounded-full bg-fill-3 px-4 t-sub font-semibold ${
                      reading || !ready ? "text-text-3" : "text-ink"
                    }`}
                  >
                    {t("Chụp ảnh bữa ăn")}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={!!reading || !ready}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        // The same photo picked again must fire again.
                        e.target.value = "";
                        void onPhoto(file);
                      }}
                    />
                  </label>
                )}
              </form>
              {ready && typed === "" && groups.length > 0 && (
                <section className="pt-3">
                  <h3 id={groupsId} className="px-4 t-foot font-semibold text-text-2">
                    {t("Nhóm món")}
                  </h3>
                  <ul aria-labelledby={groupsId} className="flex flex-wrap gap-2 px-4 pt-2">
                    {groups.map((id) => (
                      <li key={id}>
                        <Button
                          rounded
                          tonal={group !== id}
                          colors={group === id ? undefined : CHOICE}
                          type="button"
                          className="min-h-11 px-4 whitespace-nowrap"
                          aria-pressed={group === id}
                          onClick={() => {
                            setGroup((g) => (g === id ? null : id));
                            setPage(PAGE);
                          }}
                        >
                          {t(GROUPS[id])}
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <p className="px-4 pt-2 t-foot text-text-2">
                    {t("Kho có {n} món", { n: numberVi(ready.foods.length) })}
                  </p>
                </section>
              )}
              <div className="px-4 pt-2 t-sub">
                {reading === "read" && <p role="status">{t("Đang đọc món…")}</p>}
                {reading === "photo" && <p role="status">{t("Đang xem ảnh…")}</p>}
                {note && <p className="rounded-xl bg-card-2 px-3 py-2">{t(note)}</p>}
                {store === "failed" && (
                  <p role="alert">{t("Không mở được danh sách món. Bạn vẫn tự nhập được.")}</p>
                )}
              </div>
              <ul
                aria-label={t("Món tìm được")}
                className="mx-4 mt-2 overflow-hidden rounded-3xl bg-sheet-card"
              >
                {guesses.filter((g) => g.from === "read").map(guessRow)}
                {guesses.filter((g) => g.from === "mine").map(guessRow)}
                {shownRows.map((i) => (
                  <CandidateRow
                    key={keys[i]}
                    c={candidates[i] as Candidate}
                    hidden={hidden}
                    onChange={(change) =>
                      setCandidates((prev) =>
                        prev.map((x, j) => (j === i ? { ...x, ...change } : x)),
                      )
                    }
                  />
                ))}
                {shownRows.length < candidates.length && (
                  <li className="[&+&]:border-t [&+&]:border-separator">
                    <List strong inset colors={SHEET_LIST} className="m-0! rounded-none!">
                      <ListButton onClick={() => setPage((n) => n + PAGE)}>
                        {t("Xem thêm")}
                      </ListButton>
                    </List>
                  </li>
                )}
                {guesses.filter((g) => g.from === "dish").map(guessRow)}
                {/* Right above Tự nhập: the way out when the list has no such dish. */}
                {(canFind || reading === "dish" || dishNote) && (
                  <li className="[&+&]:border-t [&+&]:border-separator">
                    {dishNote && (
                      <p className="mx-4 mt-2 rounded-xl bg-card-2 px-3 py-2 t-sub">
                        {t(dishNote)}
                      </p>
                    )}
                    {reading === "dish" ? (
                      <p
                        role="status"
                        className="flex min-h-11 items-center px-4 t-body text-text-2"
                      >
                        {t("AI đang tìm món…")}
                      </p>
                    ) : (
                      canFind && (
                        <List strong inset colors={SHEET_LIST} className="m-0! rounded-none!">
                          <ListButton onClick={() => void find()}>{t("Tìm bằng AI")}</ListButton>
                        </List>
                      )
                    )}
                  </li>
                )}
                <li className="[&+&]:border-t [&+&]:border-separator">
                  <List strong inset colors={SHEET_LIST} className="m-0! rounded-none!">
                    <ListButton onClick={() => setOwn(true)}>{t("Tự nhập món…")}</ListButton>
                  </List>
                </li>
              </ul>
              {guesses.some((g) => g.from !== "mine") && (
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
              disabled={busy || held}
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
