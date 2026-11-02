import { jumpText, SITE_SHORT_VI } from "@forge/content";
import {
  type AssistantAction,
  type AssistantReply,
  type AssistantSession,
  addDays,
  ddmm,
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
import { saveMeasurements } from "../data/body.ts";
import { atTime, useFoodLog } from "../data/food.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";
import { FLAG_WORD, saveDayFlag } from "./DayFlagSheet.tsx";
import { ScalePicker } from "./FinishSheet.tsx";
import { ArrowUpIcon, ChatIcon, CheckIcon, DumbbellIcon, MicIcon, QuestionIcon } from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { hoursVi, saveSleep } from "./SleepSheet.tsx";
import { KINDS, logSport, outdoorByDefault } from "./SportLogSheet.tsx";
import { saveSteps } from "./StepsSheet.tsx";
import { GlassButton } from "./ui.tsx";
import { farOffQuestion, saveWeighIn } from "./WeighInSheet.tsx";

// "Hỏi Forge": one sentence, typed or dictated with the keyboard's mic, anywhere in the app. The
// server's AI answers and proposes actions; each shows here as a card with its values, and
// nothing is saved until "Áp dụng", which runs the same code as the sheet it stands for.

export type AssistantSetAction = Extract<AssistantAction, { type: "set" }>;

/** The session player's side: what the AI may read of the session, and how a set is logged. */
export type ChatSession = {
  summary: () => AssistantSession;
  /** Logs the set; resolves with what went wrong, or null once saved. */
  onSet: (s: AssistantSetAction) => Promise<string | null>;
};

export const AI_FAILED = "Không gửi được cho AI, thử lại hoặc ghi bằng nút +.";
const AI_OFF = "AI đang tắt cho tài khoản này, nên chưa hỏi Forge được. Vẫn ghi được bằng nút +.";
const OFFLINE = "Hỏi Forge cần mạng. Khi có mạng hãy thử lại, hoặc ghi bằng nút +.";
/** The server gives the whole turn 15 s, the food parse included. */
const CHAT_TIMEOUT_MS = 20_000;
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
    return saved?.day === day ? saved.turns : [];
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

const kindWord = (kind: string) => KINDS.find(([k]) => k === kind)?.[1] ?? kind;

function dayWord(day: string) {
  const today = localDate(new Date());
  return day === today ? "Hôm nay" : day === addDays(today, -1) ? "Hôm qua" : `Ngày ${ddmm(day)}`;
}

/** A sport's effort, a set's reps left: picked on the card when the sentence did not say. */
const needsPick = (a: AssistantAction) =>
  (a.type === "sport" && a.srpe === null) ||
  (a.type === "set" && a.rir === null && a.loadKg !== null);

/** The card's lines, in plain Vietnamese. */
function linesOf(a: AssistantAction, session: AssistantSession | null): string[] {
  switch (a.type) {
    case "weigh_in":
      return [`Cân nặng ${numberVi(a.kg)} kg`];
    case "food":
      return a.lines.map((l) => {
        const amount = l.size
          ? `${l.size} × ${numberVi(l.quantity)}`
          : `${numberVi(l.quantity)} phần (ước tính)`;
        return `${l.name} · ${amount} · ${numberVi(l.kcal)} kcal · ${a.at}`;
      });
    case "sleep":
      return [
        `Giấc ngủ ${a.bedTime} – ${a.wakeTime} · ${hoursVi(sleepMinutes(a.bedTime, a.wakeTime))}`,
      ];
    case "steps":
      return [`Bước chân ${numberVi(a.steps)} mỗi ngày`];
    case "measure":
      return [a.entries.map((e) => `${SITE_SHORT_VI[e.site]} ${numberVi(e.cm)} cm`).join(" · ")];
    case "sport":
      return [
        [
          kindWord(a.kind),
          `${a.durationMin} phút`,
          a.endedAt ? `xong lúc ${a.endedAt}` : null,
          a.srpe === null ? null : `nặng ${a.srpe}/10`,
        ]
          .filter(Boolean)
          .join(" · "),
      ];
    case "day_flag":
      return [
        a.kind === null
          ? `${dayWord(a.day)}: bỏ đánh dấu`
          : `${dayWord(a.day)}: ${FLAG_WORD[a.kind]}`,
      ];
    case "set": {
      const name =
        session?.exercises.find((e) => e.exerciseId === a.exerciseId)?.nameVi ?? a.exerciseId;
      const work = a.loadKg === null ? `${a.reps} lần` : `${numberVi(a.loadKg)} kg × ${a.reps} lần`;
      return [`${name} · ${work}${a.rir === null ? "" : `, còn dư ${a.rir}`}`];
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
          .map((j) => `${SITE_SHORT_VI[j.site]}: ${jumpText(j.site, j.previous, hidden)}`)
          .join(" "),
        yes: "Đúng, lưu số này",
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

  return async (a: AssistantAction, pick: number | undefined): Promise<Outcome> => {
    const today = localDate(new Date());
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
        case "food":
          await add(a.lines, atTime(today, a.at));
          return saved;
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
          if (srpe === undefined) return { saved: false, error: "Chọn mức nặng trước." };
          await logSport(queryClient, {
            kind: a.kind,
            durationMin: a.durationMin,
            srpe,
            outdoor: outdoorByDefault(a.kind),
            endedAt: a.endedAt ? atTime(today, a.endedAt).getTime() : null,
          });
          return saved;
        }
        case "day_flag":
          await saveDayFlag(queryClient, a.kind, a.day);
          return saved;
        case "set": {
          if (!session) return { saved: false, error: "Mở buổi tập để ghi hiệp." };
          const error = await session.onSet({ ...a, rir: a.rir ?? pick ?? null });
          return error ? { saved: false, error } : saved;
        }
        case "start_session":
          return saved;
      }
    } catch (err) {
      return { saved: false, error: failureText(err, "Chưa lưu được.") };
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
        Mở buổi tập
      </Button>
    );
  const waiting = needsPick(a) && ui.pick === undefined;
  return (
    <div className="mt-2 rounded-2xl bg-sheet-card p-3">
      <ul className="space-y-1 t-body">
        {linesOf(a, session).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {a.type === "food" && a.guessed && (
        <p className="mt-1 t-sub text-text-2">
          AI chưa đọc được câu này, đây là các món tìm theo chữ. Kiểm tra lại trước khi lưu.
        </p>
      )}
      {!card.saved && a.type === "sport" && a.srpe === null && (
        <ScalePicker legend="Nặng cỡ nào? (1–10)" value={ui.pick ?? null} onPick={onPick} />
      )}
      {!card.saved && a.type === "set" && a.rir === null && a.loadKg !== null && (
        <ScalePicker
          legend="Còn làm thêm được mấy lần?"
          from={0}
          to={5}
          value={ui.pick ?? null}
          onPick={onPick}
        />
      )}
      {card.saved ? (
        <p role="status" className="mt-2 flex items-center gap-1 t-sub text-text-2">
          <CheckIcon className="size-5" />
          Đã lưu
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
          Áp dụng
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
 * ending in a space is only the start of a line).
 */
const GUIDE: Array<{ title: string; lines: string[] }> = [
  { title: "Ghi bữa ăn, Forge tự tra calo", lines: ["Trưa nay ăn cơm tấm sườn, trà đá"] },
  { title: "Ghi cân nặng và số đo", lines: ["Sáng nay cân ", "Vòng eo 78, vòng ngực 92"] },
  {
    title: "Ghi giấc ngủ và bước chân",
    lines: ["Đêm qua ngủ từ 23h đến 6h30", "Hôm nay đi 8000 bước"],
  },
  { title: "Ghi vận động khác", lines: ["Chiều nay đá bóng 90 phút"] },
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
/** In a workout the sets come first. */
const IN_SESSION = { title: "Ghi hiệp đang tập", lines: ["Đẩy ngực 40 ký 8 lần"] };

/** The few lines most days need, above the field once a chat is under way; the meal by the hour. */
function quickLines(now: Date): string[] {
  const h = now.getHours();
  const meal = h < 10 ? "Sáng nay ăn " : h < 15 ? "Trưa nay ăn " : "Tối nay ăn ";
  return [meal, "Hôm nay còn thiếu bao nhiêu đạm?", "Sáng nay cân ", "Đêm qua ngủ từ "];
}

const lineText = (line: string) => (line.endsWith(" ") ? `${line}…` : line);
const LINE_BUTTON = "press-dim min-h-11 rounded-full bg-sheet-card px-4 text-left t-sub text-text";

/** What Forge can do, a line to try under each; a tap asks, or starts the line in the field. */
function Guide({
  inSession,
  disabled,
  onPick,
}: {
  inSession: boolean;
  disabled: boolean;
  onPick: (line: string) => void;
}) {
  return (
    <section aria-label="Cách dùng Hỏi Forge" className="space-y-4">
      {(inSession ? [IN_SESSION, ...GUIDE] : GUIDE).map((group) => (
        <div key={group.title}>
          <h3 className="t-foot font-semibold text-text-2">{group.title}</h3>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {group.lines.map((line) => (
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
        Bấm mic trên bàn phím để nói thay vì gõ. Forge chỉ lưu khi bạn bấm Áp dụng trên thẻ nó gửi.
      </p>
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
  const [day] = useState(() => localDate(new Date()));
  const [turns, setTurns] = useState<Turn[]>(() => readChat(user.id, day));
  // Today's earlier turns come back still; only the ones said in this sitting rise in.
  const restored = useRef(turns.length);
  const input = useRef<HTMLInputElement>(null);
  // The guide over a chat under way (an empty chat always shows it).
  const [guide, setGuide] = useState(false);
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
        }),
        signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
      });
    } catch (err) {
      const off = err instanceof ApiError && err.error === "ai_off";
      answer = { reply: off ? AI_OFF : AI_FAILED, actions: [] };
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

  const blocked = !user.aiEnabled ? AI_OFF : !online ? OFFLINE : null;
  return (
    <ModalSheet
      label="Hỏi Forge"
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
                aria-label="Cách dùng"
                aria-pressed={guide}
                onClick={() => setGuide((on) => !on)}
              >
                <QuestionIcon />
              </GlassButton>
            )
          }
        >
          Hỏi Forge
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
              <p className="mt-3 t-title3">{`Chào ${user.displayName}!`}</p>
              <p className="mt-1 t-sub text-text-2">
                Nhắn cho Forge như nhắn tin bình thường. Đây là những việc Forge làm được, bấm một
                dòng để thử.
              </p>
            </div>
          )}
          {(turns.length === 0 || guide) && (
            <Guide inSession={session !== undefined} disabled={blocked !== null} onPick={pick} />
          )}
          {!guide &&
            turns.map((turn, t) =>
              turn.role === "user" ? (
                <p
                  // biome-ignore lint/suspicious/noArrayIndexKey: turns are only ever appended.
                  key={t}
                  className={`ml-auto w-fit max-w-[85%] rounded-2xl bg-tint px-3 py-2 text-white ${t >= restored.current ? "bubble-in" : ""}`}
                >
                  {turn.text}
                </p>
              ) : (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: turns are only ever appended.
                  key={t}
                  className={`flex max-w-[92%] items-start gap-2 ${t >= restored.current ? "bubble-in" : ""}`}
                >
                  <ForgeAvatar />
                  <div className="min-w-0">
                    <p className="w-fit whitespace-pre-line rounded-2xl bg-sheet-card px-3 py-2">
                      {turn.text}
                    </p>
                    {turn.cards?.map((card, c) => (
                      <ActionCard
                        // biome-ignore lint/suspicious/noArrayIndexKey: a turn's cards never change order.
                        key={c}
                        card={card}
                        ui={ui[keyOf(t, c)] ?? {}}
                        session={summary}
                        onApply={() => void applyOne(t, c, card)}
                        onConfirm={() => {
                          const q = ui[keyOf(t, c)]?.question;
                          if (q) void run(t, c, q.confirm);
                        }}
                        onPick={(n) => patchUi(keyOf(t, c), { pick: n })}
                        onClose={onClose}
                      />
                    ))}
                    {(turn.cards?.filter((x) => !x.saved && x.action.type !== "start_session")
                      .length ?? 0) > 1 && (
                      <Button
                        rounded
                        clear
                        className="mt-2 min-h-11"
                        onClick={() => void applyAll(t)}
                      >
                        Áp dụng tất cả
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
                <span className="sr-only">Forge đang đọc…</span>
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
            aria-label="Gợi ý nhanh"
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
            Hỏi hoặc nhờ Forge ghi
          </label>
          <input
            ref={input}
            id="assistant-text"
            type="text"
            autoComplete="off"
            enterKeyHint="send"
            maxLength={500}
            placeholder="Hỏi hoặc nhờ Forge ghi"
            className="h-11 min-w-0 flex-1 rounded-full bg-sheet-card px-4 t-body text-text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <GlassButton
            prominent
            type="submit"
            aria-label="Gửi"
            disabled={!draft.trim() || busy || blocked !== null}
          >
            <ArrowUpIcon />
          </GlassButton>
        </form>
      </div>
    </ModalSheet>
  );
}

/**
 * The chat button: a glass control in a top bar (the workout screen), or, `dock`, the round glass
 * button beside the tab bar on the root tabs, as iOS 26 sets search beside its tabs, in the
 * thumb's reach. The sheet opens on the body (a bar would clip it).
 */
export function AssistantButton({
  session,
  dock = false,
}: {
  session?: ChatSession;
  dock?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = { "aria-label": "Hỏi Forge", "aria-haspopup": "dialog" } as const;
  return (
    <>
      {dock ? (
        <button
          type="button"
          {...label}
          className="glass press-sink flex size-[62px] shrink-0 items-center justify-center rounded-full text-ink"
          onClick={() => setOpen(true)}
        >
          <ChatIcon className="size-[26px]" />
        </button>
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
