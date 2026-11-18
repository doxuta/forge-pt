import { exerciseById, jumpText, SITE_SHORT_VI } from "@forge/content";
import {
  type AssistantAction,
  type AssistantReply,
  type AssistantSession,
  addDays,
  localDate,
  type Site,
  sleepMinutes,
} from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { Button } from "konsta/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getActiveSession } from "../data/activeSession.ts";
import { saveNote } from "../data/assistantNotes.ts";
import { saveMeasurements } from "../data/body.ts";
import { saveDayMarks } from "../data/dayMarks.ts";
import { atTime, useFoodLog } from "../data/food.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { shown, useHiddenNumbers, withoutNumbers } from "../lib/hideNumbers.ts";
import { exName, lang, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";
import { inSeconds } from "../lib/sessionView.ts";
import { dayShort, FLAG_WORD, saveDayFlag } from "./DayFlagSheet.tsx";
import { ScalePicker } from "./FinishSheet.tsx";
import { ArrowUpIcon, ChatIcon, CheckIcon, DumbbellIcon, MicIcon, QuestionIcon } from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { hoursVi, saveSleep } from "./SleepSheet.tsx";
import { KINDS, logSport, outdoorByDefault, sportClashes, sportTooOld } from "./SportLogSheet.tsx";
import { saveSteps } from "./StepsSheet.tsx";
import { KIDNEY_PROTEIN_G_PER_KG, savedTargets } from "./TargetCard.tsx";
import { GlassButton, LinkRow } from "./ui.tsx";
import { farOffQuestion, saveWeighIn } from "./WeighInSheet.tsx";
import { WhySheet } from "./WhySheet.tsx";

// "Hỏi Forge": one sentence, typed or dictated with the keyboard's mic, anywhere in the app. The
// server's AI answers and proposes actions; each shows here as a card with its values, and
// nothing is saved until "Áp dụng", which runs the same code as the sheet it stands for.

export type AssistantSetAction = Extract<AssistantAction, { type: "set" }>;

/** A load far from the planned or last one, asked about before the set is logged (as the form does). */
export type SetQuestion = { text: string; yes: string };

/** The session player's side: what the AI may read of the session, and how a set is logged. */
export type ChatSession = {
  summary: () => AssistantSession;
  /**
   * Logs the set; resolves with what went wrong, the question to ask first, or null once saved.
   * `confirmed`: the question was answered yes.
   */
  onSet: (s: AssistantSetAction, confirmed?: boolean) => Promise<string | SetQuestion | null>;
};

// Vietnamese keys, shown through t().
export const AI_FAILED = "Không gửi được cho AI. Thử lại, hoặc ghi bằng nút +.";
const AI_OFF = "AI đang tắt cho tài khoản này. Bạn vẫn ghi được bằng nút +.";
const OFFLINE = "Hỏi Forge cần mạng. Có mạng thì thử lại, hoặc ghi bằng nút +.";
/** The server gives the whole turn 30 s, the food parse included. */
const CHAT_TIMEOUT_MS = 35_000;
/** How far ahead of its clock POST /api/sync takes a meal or a match, and how far back. */
const AHEAD_MS = 5 * 60_000;
const WEEK_MS = 7 * 86_400_000;
/** Vietnamese keys: shown through t(). A card has no time field, so neither asks to pick one. */
const MEAL_NOT_YET = "Giờ ăn này chưa tới.";
const TOO_OLD = "Đã quá một tuần nên không ghi được nữa.";
/** Turns sent with each question; the server takes at most 10. */
const HISTORY = 10;

type Card = { action: AssistantAction; saved: boolean };
type Turn = { role: "user" | "assistant"; text: string; cards?: Card[] };
type CardUi = {
  busy?: boolean;
  error?: string;
  question?: { text: string; yes: string; confirm: () => Promise<Outcome> };
  /** Picked on the card when the sentence did not say: a sport's effort, a set's reps left. */
  pick?: number;
};
type Outcome =
  | { saved: true }
  | { saved: false; error: string }
  | { saved: false; question: NonNullable<CardUi["question"]> };

// ---------------------------------------------------------------- today's chat, kept per tab

const keyOf = (userId: string) => `forge.chat.${userId}`;

/** Today's turns; another day's chat is gone. Storage can throw (private mode): a lost chat. */
function readChat(userId: string, day: string): Turn[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(userId)) ?? "null") as {
      day: string;
      turns: Turn[];
    } | null;
    if (saved?.day !== day) return [];
    // A meal or a match saved before cards carried their day (the last version, same tab) is of
    // the chat's day, which is today.
    const dated = (a: AssistantAction): AssistantAction =>
      (a.type === "food" || a.type === "sport") && !a.day ? { ...a, day } : a;
    return saved.turns.map((turn) =>
      turn.cards
        ? { ...turn, cards: turn.cards.map((c) => ({ ...c, action: dated(c.action) })) }
        : turn,
    );
  } catch {
    return [];
  }
}

function writeChat(userId: string, day: string, turns: Turn[]) {
  try {
    sessionStorage.setItem(keyOf(userId), JSON.stringify({ day, turns }));
  } catch {}
}

// ---------------------------------------------------------------- what a card says

const kindWord = (kind: string) => t(KINDS.find(([k]) => k === kind)?.[1] ?? kind);

/** How jumpText speaks here: this screen's language, numbers and dates. */
const SAY = { t, num: numberVi, day: dayShort };

function dayWord(day: string) {
  const today = localDate(new Date());
  return day === today
    ? t("Hôm nay")
    : day === addDays(today, -1)
      ? t("Hôm qua")
      : t("Ngày {date}", { date: dayShort(day) });
}

/** A meal's or a match's day on its card: none for today, which every card means by default. */
const pastDay = (day: string) => (day === localDate(new Date()) ? null : dayWord(day));

/** A set's line, each case whole: "Đẩy ngực · 40 kg × 8 lần, còn dư 2"; a hold or carry in giây. */
function setLine(
  name: string,
  loadKg: number | null,
  reps: number,
  rir: number | null,
  hidden: boolean,
  seconds: boolean,
): string {
  const kg = loadKg === null ? "" : shown(numberVi(loadKg), hidden);
  const vars = { name, kg, n: reps, rir: rir ?? "" };
  if (seconds)
    return loadKg === null ? t("{name} · {n} giây", vars) : t("{name} · {kg} kg × {n} giây", vars);
  if (loadKg === null)
    return rir === null ? t("{name} · {n} lần", vars) : t("{name} · {n} lần, còn dư {rir}", vars);
  return rir === null
    ? t("{name} · {kg} kg × {n} lần", vars)
    : t("{name} · {kg} kg × {n} lần, còn dư {rir}", vars);
}

/** A loaded set's reps left, unsaid: picked on the card. A carry (seconds) has none. */
const needsRir = (a: AssistantAction) =>
  a.type === "set" && a.rir === null && a.loadKg !== null && !inSeconds(exerciseById(a.exerciseId));

/** A sport's effort, a set's reps left: picked on the card when the sentence did not say. */
const needsPick = (a: AssistantAction) => (a.type === "sport" && a.srpe === null) || needsRir(a);

/** The card's lines, in plain words. Dish names stay as logged; under Ẩn số the figures go. */
function linesOf(a: AssistantAction, session: AssistantSession | null, hidden: boolean): string[] {
  const n = (x: number) => shown(numberVi(x), hidden);
  switch (a.type) {
    case "weigh_in":
      return [t("Cân nặng hôm nay {kg} kg", { kg: n(a.kg) })];
    case "food": {
      const day = pastDay(a.day);
      return a.lines.map((l) => {
        const amount = l.size
          ? `${l.size} × ${numberVi(l.quantity)}`
          : t("{n} phần (ước tính)", { n: numberVi(l.quantity) });
        return `${l.name} · ${amount} · ${n(l.kcal)} kcal · ${day ? `${day} ` : ""}${a.at}`;
      });
    }
    case "sleep":
      return [
        t("Giấc ngủ {bed} – {wake} · {hours}", {
          bed: a.bedTime,
          wake: a.wakeTime,
          hours: hoursVi(sleepMinutes(a.bedTime, a.wakeTime)),
        }),
      ];
    case "steps":
      return [t("Bước chân {n} mỗi ngày", { n: n(a.steps) })];
    case "measure":
      return [a.entries.map((e) => `${t(SITE_SHORT_VI[e.site])} ${n(e.cm)} cm`).join(" · ")];
    case "sport":
      return [
        [
          kindWord(a.kind),
          t("{min} phút", { min: a.durationMin }),
          pastDay(a.day),
          a.endedAt ? t("xong lúc {time}", { time: a.endedAt }) : null,
          a.srpe === null ? null : t("nặng {srpe}/10", { srpe: a.srpe }),
        ]
          .filter(Boolean)
          .join(" · "),
      ];
    case "day_mark": {
      const what = a.food && a.sleep ? t("Ăn đủ, ngủ đủ") : a.food ? t("Ăn đủ") : t("Ngủ đủ");
      const first = a.days.at(-1) ?? "";
      const last = a.days[0] ?? "";
      return [
        first === last
          ? `${dayWord(last)}: ${what}`
          : t("{from} – {to}: {what}", { from: dayWord(first), to: dayWord(last), what }),
        t("Chỉ đánh dấu là đã xong, không ghi món hay giờ ngủ."),
      ];
    }
    case "note":
      return [
        t("Nhớ: “{text}”", { text: a.text }),
        t("Forge sẽ đọc lại điều này mỗi lần trả lời bạn."),
      ];
    case "day_flag":
      return [
        a.kind === null
          ? t("{day}: bỏ đánh dấu", { day: dayWord(a.day) })
          : `${dayWord(a.day)}: ${t(FLAG_WORD[a.kind])}`,
      ];
    case "set": {
      const nameVi = session?.exercises.find((e) => e.exerciseId === a.exerciseId)?.nameVi;
      const name = exName(exerciseById(a.exerciseId), nameVi ?? a.exerciseId);
      return [
        setLine(name, a.loadKg, a.reps, a.rir, hidden, inSeconds(exerciseById(a.exerciseId))),
      ];
    }
    case "start_session":
      return [];
  }
}

// ---------------------------------------------------------------- applying a card

/** Runs a card through the same code as the sheet it stands for. */
function useApply(session: ChatSession | undefined) {
  const queryClient = useQueryClient();
  const { add } = useFoodLog();
  const [hidden] = useHiddenNumbers();
  const saved = { saved: true } as const;

  const measure = async (
    entries: Array<{ site: Site; readings: number[]; confirm?: true }>,
  ): Promise<Outcome> => {
    const results = await saveMeasurements(queryClient, entries);
    const jumps = results.flatMap((r) => (!r.saved && r.reason === "jump" ? [r] : []));
    if (jumps.length === 0) return saved;
    return {
      saved: false,
      question: {
        text: jumps
          .map((j) => `${t(SITE_SHORT_VI[j.site])}: ${jumpText(j.site, j.previous, hidden, SAY)}`)
          .join(" "),
        yes: t("Đúng, lưu số này"),
        confirm: () =>
          measure(
            jumps.flatMap((j) => {
              const e = entries.find((x) => x.site === j.site);
              return e ? [{ site: j.site, readings: e.readings, confirm: true as const }] : [];
            }),
          ),
      },
    };
  };

  // A card's day was fixed when Forge answered, so one applied after midnight still lands on the
  // day it meant. What the server would refuse after the card said Đã lưu is stopped here: a time
  // still to come (a phone clock behind the server's), or a week gone (a card left open for days).
  const notYet = (at: number) => at > Date.now() + AHEAD_MS;
  const tooOld = (at: number) => at < Date.now() - WEEK_MS;

  return async (a: AssistantAction, pick: number | undefined): Promise<Outcome> => {
    try {
      switch (a.type) {
        case "weigh_in": {
          const s = await saveWeighIn(queryClient, { kg: a.kg });
          if (s.weighIn.status !== "excluded") return saved;
          // Stored but left out of the average: saved only once he says the number is right.
          const q = farOffQuestion(s.weighIn.kg, s.refKg, hidden);
          return {
            saved: false,
            question: {
              text: `${q.head} ${q.rest}`,
              yes: q.yes,
              confirm: async () => {
                await saveWeighIn(queryClient, { kg: a.kg, confirm: true });
                return saved;
              },
            },
          };
        }
        case "food": {
          const at = atTime(a.day, a.at);
          if (notYet(at.getTime())) return { saved: false, error: t(MEAL_NOT_YET) };
          if (tooOld(at.getTime())) return { saved: false, error: t(TOO_OLD) };
          await add(a.lines, at);
          return saved;
        }
        case "sleep":
          await saveSleep(queryClient, { bedTime: a.bedTime, wakeTime: a.wakeTime });
          return saved;
        case "steps":
          await saveSteps(queryClient, a.steps);
          return saved;
        case "measure":
          return await measure(a.entries.map((e) => ({ site: e.site, readings: [e.cm] })));
        case "sport": {
          const srpe = a.srpe ?? pick;
          if (srpe === undefined) return { saved: false, error: t("Chọn mức nặng trước.") };
          const endedAt = a.endedAt ? atTime(a.day, a.endedAt).getTime() : null;
          if (endedAt !== null && notYet(endedAt))
            return { saved: false, error: t("Giờ kết thúc không được ở tương lai.") };
          // The server dates a match by its start.
          const startedAt = (endedAt ?? Date.now()) - a.durationMin * 60_000;
          if (sportTooOld(startedAt)) return { saved: false, error: t(TOO_OLD) };
          if (await sportClashes(queryClient, startedAt, a.durationMin))
            return {
              saved: false,
              error: t("Trùng giờ với buổi đã ghi. Xoá buổi đó hoặc đổi giờ kết thúc."),
            };
          await logSport(queryClient, {
            kind: a.kind,
            durationMin: a.durationMin,
            srpe,
            outdoor: outdoorByDefault(a.kind),
            endedAt,
          });
          return saved;
        }
        case "day_mark":
          await saveDayMarks(queryClient, a.days, {
            ...(a.food && { food: true }),
            ...(a.sleep && { sleep: true }),
          });
          return saved;
        case "note":
          await saveNote(queryClient, a.text);
          return saved;
        case "day_flag":
          await saveDayFlag(queryClient, a.kind, a.day);
          return saved;
        case "set": {
          if (!session) return { saved: false, error: t("Mở buổi tập để ghi hiệp.") };
          const set = { ...a, rir: a.rir ?? pick ?? null };
          const result = (r: string | SetQuestion | null): Outcome =>
            r === null ? saved : typeof r === "string" ? { saved: false, error: r } : ask(r);
          const ask = (q: SetQuestion): Outcome => ({
            saved: false,
            question: { ...q, confirm: async () => result(await session.onSet(set, true)) },
          });
          return result(await session.onSet(set));
        }
        case "start_session":
          return saved;
      }
    } catch (err) {
      return { saved: false, error: failureText(err, t("Chưa lưu được.")) };
    }
  };
}

// ---------------------------------------------------------------- the sheet

function ActionCard({
  card,
  ui,
  session,
  onApply,
  onConfirm,
  onPick,
  onClose,
}: {
  card: Card;
  ui: CardUi;
  session: AssistantSession | null;
  onApply: () => void;
  onConfirm: () => void;
  onPick: (n: number) => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [hidden] = useHiddenNumbers();
  const a = card.action;
  if (a.type === "start_session")
    return (
      <Button
        rounded
        tonal
        className="mt-2 min-h-11"
        // The session in progress if there is one, else Hôm nay and its start button. The sheet
        // closes either way: on Hôm nay it would cover that button.
        onClick={() =>
          void getActiveSession()
            .catch(() => undefined)
            .then((s) => {
              onClose();
              return s
                ? navigate({ to: "/tap/$sessionId", params: { sessionId: s.sessionId } })
                : navigate({ to: "/" });
            })
        }
      >
        {t("Mở buổi tập")}
      </Button>
    );
  const waiting = needsPick(a) && ui.pick === undefined;
  return (
    <div className="mt-2 rounded-2xl bg-sheet-card p-3">
      <ul className="space-y-1 t-body">
        {linesOf(a, session, hidden).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {a.type === "food" && a.guessed && (
        <p className="mt-1 t-sub text-text-2">
          {t("AI chưa hiểu câu này, đây là các món tìm theo chữ. Xem lại trước khi lưu.")}
        </p>
      )}
      {a.type === "weigh_in" && a.guessed && (
        <p className="mt-1 t-sub text-text-2">
          {t("AI chưa đọc câu này, đây là số Forge tự đọc. Xem lại trước khi lưu.")}
        </p>
      )}
      {!card.saved && a.type === "sport" && a.srpe === null && (
        <ScalePicker legend={t("Nặng cỡ nào? (1–10)")} value={ui.pick ?? null} onPick={onPick} />
      )}
      {!card.saved && needsRir(a) && (
        <ScalePicker
          legend={t("Còn làm thêm được mấy lần?")}
          from={0}
          to={5}
          value={ui.pick ?? null}
          onPick={onPick}
        />
      )}
      {card.saved ? (
        <p role="status" className="mt-2 flex items-center gap-1 t-sub text-text-2">
          <CheckIcon className="size-5" />
          {t("Đã lưu")}
        </p>
      ) : ui.question ? (
        <div className="mt-2 space-y-2">
          <p className="t-sub">{ui.question.text}</p>
          <Button rounded className="min-h-11" disabled={ui.busy} onClick={onConfirm}>
            {ui.question.yes}
          </Button>
        </div>
      ) : (
        <Button rounded className="mt-2 min-h-11" disabled={ui.busy || waiting} onClick={onApply}>
          {t("Áp dụng")}
        </Button>
      )}
      {ui.error && (
        <p role="alert" className="mt-1 t-sub">
          {ui.error}
        </p>
      )}
    </div>
  );
}

/**
 * What Hỏi Forge does, with lines to try under each: the guide and the suggestions in one. A
 * question goes out at once; any other line waits in the field for his own numbers or dish (one
 * ending in a space is only the start of a line). Vietnamese keys: each line is translated before
 * it is shown or sent, and its English keeps the trailing space or "?".
 */
const GUIDE: Array<{ title: string; lines: string[] }> = [
  { title: "Ghi bữa ăn, Forge tự tra calo", lines: ["Trưa nay ăn cơm tấm sườn, trà đá"] },
  { title: "Ghi cân nặng và số đo", lines: ["Sáng nay cân ", "Vòng eo 78, vòng ngực 92"] },
  {
    title: "Ghi giấc ngủ và bước chân",
    lines: ["Đêm qua ngủ từ 23h đến 6h30", "Tuần qua trung bình 8000 bước mỗi ngày"],
  },
  { title: "Ghi vận động khác", lines: ["Vừa đá bóng 90 phút"] },
  { title: "Báo ốm hay đi vắng", lines: ["Hôm nay bị sốt, nghỉ tập"] },
  {
    title: "Hỏi về hôm nay và tuần này",
    lines: [
      "Hôm nay còn thiếu bao nhiêu đạm?",
      "Buổi tập hôm nay có gì?",
      "Tuần này tôi tập mấy buổi rồi?",
    ],
  },
];
const PROTEIN_LEFT = "Hôm nay còn thiếu bao nhiêu đạm?";
/**
 * A kidney user's protein is a ceiling, so their line never asks what is still missing (owner
 * ruling: never told to eat more protein). ponytail: read from today's saved targets, which Hôm nay
 * keeps; with no copy yet the usual line shows. Upgrade path: the targets query.
 */
const asked = (line: string) =>
  line === PROTEIN_LEFT && savedTargets()?.macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG
    ? "Hôm nay đã ăn bao nhiêu đạm?"
    : line;
/** In a workout the sets come first. */
const IN_SESSION = { title: "Ghi hiệp đang tập", lines: ["Đẩy ngực 40 ký 8 lần"] };

/** The few lines most days need, above the field once a chat is under way; the meal by the hour. */
function quickLines(now: Date): string[] {
  const h = now.getHours();
  const meal =
    h < 10 ? "Sáng nay ăn " : h < 15 ? "Trưa nay ăn " : h < 17 ? "Chiều nay ăn " : "Tối nay ăn ";
  return [meal, PROTEIN_LEFT, "Sáng nay cân ", "Đêm qua ngủ từ "].map((line) => t(asked(line)));
}

const lineText = (line: string) => (line.endsWith(" ") ? `${line}…` : line);
const LINE_BUTTON = "press-dim min-h-11 rounded-full bg-sheet-card px-4 text-left t-sub text-text";

/** What Forge can do, a line to try under each; a tap asks, or starts the line in the field. */
function Guide({
  inSession,
  disabled,
  onPick,
  onLearn,
}: {
  inSession: boolean;
  disabled: boolean;
  onPick: (line: string) => void;
  onLearn: () => void;
}) {
  return (
    <section aria-label={t("Cách dùng Hỏi Forge")} className="space-y-4">
      {(inSession ? [IN_SESSION, ...GUIDE] : GUIDE).map((group) => (
        <div key={group.title}>
          <h3 className="t-foot font-semibold text-text-2">{t(group.title)}</h3>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {group.lines
              .map((line) => t(asked(line)))
              .map((line) => (
                <li key={line}>
                  <button
                    type="button"
                    className={LINE_BUTTON}
                    disabled={disabled}
                    onClick={() => onPick(line)}
                  >
                    {lineText(line)}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
      <p className="flex items-start gap-2 t-foot text-text-2">
        <MicIcon className="mt-px size-4 shrink-0" />
        {t("Bấm mic trên bàn phím để nói thay vì gõ.")}
      </p>
      {/* How cards and Áp dụng work, and what the AI is sent: library cards, not guide text. */}
      <LinkRow sheet className="mx-0!" onClick={onLearn}>
        {t("Tìm hiểu thêm về Hỏi Forge")}
      </LinkRow>
    </section>
  );
}

/** Forge's face in the chat: the app's dumbbell on the tint, as on the invite screen. */
function ForgeAvatar() {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tint text-white"
    >
      <DumbbellIcon className="size-4" />
    </span>
  );
}

/** The chat: today's turns, a card under each proposed action, the field to ask. Render only while open. */
export function AssistantSheet({
  session,
  onClose,
}: {
  session?: ChatSession;
  onClose: () => void;
}) {
  const { user } = useRouteContext({ from: "/_app" });
  const online = useOnline();
  const [hidden] = useHiddenNumbers();
  const [day] = useState(() => localDate(new Date()));
  const [turns, setTurns] = useState<Turn[]>(() => readChat(user.id, day));
  // Today's earlier turns come back still; only the ones said in this sitting rise in.
  const restored = useRef(turns.length);
  const input = useRef<HTMLInputElement>(null);
  // The guide over a chat under way (an empty chat always shows it).
  const [guide, setGuide] = useState(false);
  const [why, setWhy] = useState(false);
  const [ui, setUi] = useState<Record<string, CardUi>>({});
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const apply = useApply(session);
  const list = useRef<HTMLDivElement>(null);
  const summary = session?.summary() ?? null;

  useEffect(() => writeChat(user.id, day, turns), [user.id, day, turns]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on each new turn.
  useEffect(() => {
    list.current?.scrollTo?.({ top: list.current.scrollHeight });
  }, [turns.length, busy]);

  const keyOf = (t: number, c: number) => `${t}:${c}`;
  const patchUi = (key: string, change: CardUi) =>
    setUi((prev) => ({ ...prev, [key]: { ...prev[key], ...change } }));
  const markSaved = (t: number, c: number) =>
    setTurns((prev) =>
      prev.map((turn, i) =>
        i === t && turn.cards
          ? {
              ...turn,
              cards: turn.cards.map((card, j) => (j === c ? { ...card, saved: true } : card)),
            }
          : turn,
      ),
    );

  /** Runs one card (or its confirmation); true once it is saved. */
  async function run(t: number, c: number, step: () => Promise<Outcome>): Promise<boolean> {
    const key = keyOf(t, c);
    patchUi(key, { busy: true, error: undefined });
    const out = await step();
    if (out.saved) {
      patchUi(key, { busy: false, question: undefined });
      markSaved(t, c);
      return true;
    }
    patchUi(
      key,
      "error" in out ? { busy: false, error: out.error } : { busy: false, question: out.question },
    );
    return false;
  }
  const applyOne = (t: number, c: number, card: Card) =>
    run(t, c, () => apply(card.action, ui[keyOf(t, c)]?.pick));

  /** Every card of a turn in order, stopping at the first that needs him (a question, a pick). */
  async function applyAll(t: number) {
    const cards = turns[t]?.cards ?? [];
    for (const [c, card] of cards.entries()) {
      if (card.saved || card.action.type === "start_session") continue;
      if (needsPick(card.action) && ui[keyOf(t, c)]?.pick === undefined) return;
      if (!(await applyOne(t, c, card))) return;
    }
  }

  function send(e: FormEvent) {
    e.preventDefault();
    void submit(draft.trim());
  }

  /** A suggested line: a question goes out at once, any other waits in the field for his own. */
  function pick(line: string) {
    setGuide(false);
    if (line.endsWith("?")) void submit(line);
    else {
      setDraft(line);
      input.current?.focus();
    }
  }

  async function submit(text: string) {
    if (!text || busy || !online || !user.aiEnabled) return;
    const next: Turn[] = [...turns, { role: "user", text }];
    setTurns(next);
    setDraft("");
    setBusy(true);
    let answer: AssistantReply;
    try {
      answer = await api<AssistantReply>("/api/assistant", {
        method: "POST",
        body: JSON.stringify({
          messages: next
            .slice(-HISTORY)
            .map((m) => ({ role: m.role, text: m.text.slice(0, 1000) })),
          ...(session && { activeSession: session.summary() }),
          // The server answers in this language.
          lang: lang(),
          ...(hidden && { hidden: true }),
        }),
        signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
      });
    } catch (err) {
      const off = err instanceof ApiError && err.error === "ai_off";
      answer = { reply: t(off ? AI_OFF : AI_FAILED), actions: [] };
    }
    setTurns((prev) => [
      ...prev,
      {
        role: "assistant",
        text: answer.reply,
        cards: answer.actions.map((action) => ({ action, saved: false })),
      },
    ]);
    setBusy(false);
  }

  const blocked = !user.aiEnabled ? t(AI_OFF) : !online ? t(OFFLINE) : null;
  return (
    <ModalSheet
      label={t("Hỏi Forge")}
      onClose={onClose}
      // An empty chat opens on its greeting and starters, keyboard down; a chat under way opens
      // ready to type.
      focusId={restored.current > 0 ? "assistant-text" : undefined}
    >
      <div className="flex h-[min(85vh,calc(var(--vvh,100vh)-1rem))] flex-col">
        <SheetTitle
          onClose={onClose}
          action={
            turns.length > 0 && (
              <GlassButton
                aria-label={t("Cách dùng")}
                aria-pressed={guide}
                onClick={() => setGuide((on) => !on)}
              >
                <QuestionIcon />
              </GlassButton>
            )
          }
        >
          {t("Hỏi Forge")}
        </SheetTitle>
        <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {turns.length === 0 && (
            <div className="flex flex-col items-center pt-2 text-center">
              <span
                aria-hidden="true"
                className="flex size-14 items-center justify-center rounded-[16px] bg-tint text-white"
              >
                <DumbbellIcon className="size-8" />
              </span>
              <p className="mt-3 t-title3">{t("Chào {name}!", { name: user.displayName })}</p>
              <p className="mt-1 t-sub text-text-2">
                {t("Cứ nhắn như nhắn tin bình thường, hoặc bấm một dòng bên dưới để thử.")}
              </p>
            </div>
          )}
          {(turns.length === 0 || guide) && (
            <Guide
              inSession={session !== undefined}
              disabled={blocked !== null}
              onPick={pick}
              onLearn={() => setWhy(true)}
            />
          )}
          {!guide &&
            turns.map((turn, ti) =>
              turn.role === "user" ? (
                <p
                  // biome-ignore lint/suspicious/noArrayIndexKey: turns are only ever appended.
                  key={ti}
                  className={`ml-auto w-fit max-w-[85%] rounded-2xl bg-tint px-3 py-2 text-white ${ti >= restored.current ? "bubble-in" : ""}`}
                >
                  {turn.text}
                </p>
              ) : (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: turns are only ever appended.
                  key={ti}
                  className={`flex max-w-[92%] items-start gap-2 ${ti >= restored.current ? "bubble-in" : ""}`}
                >
                  <ForgeAvatar />
                  <div className="min-w-0">
                    <p className="w-fit whitespace-pre-line rounded-2xl bg-sheet-card px-3 py-2">
                      {hidden
                        ? withoutNumbers(turn.text) ||
                          t("Câu trả lời có số nên đang ẩn. Tắt Ẩn số để xem.")
                        : turn.text}
                    </p>
                    {turn.cards?.map((card, c) => (
                      <ActionCard
                        // biome-ignore lint/suspicious/noArrayIndexKey: a turn's cards never change order.
                        key={c}
                        card={card}
                        ui={ui[keyOf(ti, c)] ?? {}}
                        session={summary}
                        onApply={() => void applyOne(ti, c, card)}
                        onConfirm={() => {
                          const q = ui[keyOf(ti, c)]?.question;
                          if (q) void run(ti, c, q.confirm);
                        }}
                        onPick={(n) => patchUi(keyOf(ti, c), { pick: n })}
                        onClose={onClose}
                      />
                    ))}
                    {(turn.cards?.filter((x) => !x.saved && x.action.type !== "start_session")
                      .length ?? 0) > 1 && (
                      <Button
                        rounded
                        clear
                        className="mt-2 min-h-11"
                        onClick={() => void applyAll(ti)}
                      >
                        {t("Áp dụng tất cả")}
                      </Button>
                    )}
                  </div>
                </div>
              ),
            )}
          {busy && (
            <div role="status" className="bubble-in flex items-center gap-2">
              <ForgeAvatar />
              <span className="flex h-9 items-center gap-1 rounded-2xl bg-sheet-card px-3">
                <span className="sr-only">{t("Forge đang đọc…")}</span>
                <span aria-hidden="true" className="typing-dot" />
                <span aria-hidden="true" className="typing-dot [animation-delay:150ms]" />
                <span aria-hidden="true" className="typing-dot [animation-delay:300ms]" />
              </span>
            </div>
          )}
        </div>
        {blocked && (
          <p role="alert" className="px-4 pb-2 t-sub">
            {blocked}
          </p>
        )}
        {turns.length > 0 && !guide && !draft && !busy && blocked === null && (
          <ul
            aria-label={t("Gợi ý nhanh")}
            className="flex gap-2 overflow-x-auto px-4 pt-2 [scrollbar-width:none]"
          >
            {quickLines(new Date()).map((line) => (
              <li key={line} className="shrink-0">
                <button
                  type="button"
                  className={`${LINE_BUTTON} whitespace-nowrap`}
                  onClick={() => pick(line)}
                >
                  {lineText(line)}
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          onSubmit={send}
          noValidate
          className="flex items-center gap-2 px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]"
        >
          <label htmlFor="assistant-text" className="sr-only">
            {t("Hỏi hoặc nhờ Forge ghi")}
          </label>
          <input
            ref={input}
            id="assistant-text"
            type="text"
            autoComplete="off"
            enterKeyHint="send"
            maxLength={500}
            placeholder={t("Hỏi hoặc nhờ Forge ghi")}
            className="h-11 min-w-0 flex-1 rounded-full bg-sheet-card px-4 t-body text-text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <GlassButton
            prominent
            type="submit"
            aria-label={t("Gửi")}
            disabled={!draft.trim() || busy || blocked !== null}
          >
            <ArrowUpIcon />
          </GlassButton>
        </form>
      </div>
      {why && (
        <WhySheet
          reasons={[]}
          topics={["edu.ai.assistant", "edu.ai.data_sent"]}
          onClose={() => setWhy(false)}
        />
      )}
    </ModalSheet>
  );
}

/**
 * The chat button: a glass control in a top bar (the workout screen), or, `dock`, the tint circle
 * in the middle of the tab bar on the root tabs, in the thumb's reach. The sheet opens on the body
 * (a bar would clip it).
 */
export function AssistantButton({
  session,
  dock = false,
}: {
  session?: ChatSession;
  dock?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = { "aria-label": t("Hỏi Forge"), "aria-haspopup": "dialog" } as const;
  return (
    <>
      {dock ? (
        <span className="flex h-full flex-1 items-center justify-center">
          <button
            type="button"
            {...label}
            className="press-sink flex size-[50px] items-center justify-center rounded-full bg-tint text-white"
            onClick={() => setOpen(true)}
          >
            <ChatIcon className="size-[26px]" />
          </button>
        </span>
      ) : (
        <GlassButton {...label} onClick={() => setOpen(true)}>
          <ChatIcon />
        </GlassButton>
      )}
      {open &&
        createPortal(
          <AssistantSheet session={session} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}
