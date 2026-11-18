import type { DayFlagKind } from "./checkin.ts";
import type { RecentFood } from "./food.ts";
import type { Site } from "./girth.ts";
import type { SyncOp } from "./sync.ts";

// "Hỏi Forge" (POST /api/assistant): the AI reads a sentence and proposes actions from this closed
// set; the server checks each against the bounds of the endpoint or op it maps to, and the user
// applies each one with a tap. Nothing here is ever saved by the server.

export type SportKind = Extract<SyncOp, { op: "sport.log" }>["kind"];

export type AssistantAction =
  /**
   * Lines resolved by the food parse; `at` is "HH:MM" (Vietnam) on `day`, today or one of the 6
   * days before, never in the future. The day is fixed when the reply is made, so a card applied
   * after midnight still logs the meal on the day it was eaten.
   */
  | { type: "food"; text: string; day: string; at: string; lines: RecentFood[]; guessed: boolean }
  /** guessed: Forge read the number itself, the AI being out; the card says to check it. */
  | { type: "weigh_in"; kg: number; guessed?: boolean }
  | { type: "sleep"; bedTime: string; wakeTime: string }
  | { type: "steps"; steps: number }
  | { type: "measure"; entries: Array<{ site: Site; cm: number }> }
  /**
   * srpe null: he did not say how hard; the card asks before it can be applied. endedAt is "HH:MM"
   * on `day` (as food); null on today only: it just ended.
   */
  | {
      type: "sport";
      kind: SportKind;
      durationMin: number;
      srpe: number | null;
      day: string;
      endedAt: string | null;
    }
  | { type: "day_flag"; kind: DayFlagKind | null; day: string }
  /**
   * "Ăn đủ, ngủ đủ" on days he did not log (PUT /api/day-marks), newest first: his word, not a log.
   * Each of food and sleep is set when true; false leaves that side as it is.
   */
  | { type: "day_mark"; days: string[]; food: boolean; sleep: boolean }
  /**
   * Something about himself to keep for later chats ("tôi ngủ ngày"), in his words: saved by his
   * tap (POST /api/assistant/notes) and read back into the assistant's data from then on.
   */
  | { type: "note"; text: string }
  /** One set of an exercise of the session in progress; rir null: the card asks when it needs one. */
  | { type: "set"; exerciseId: string; loadKg: number | null; reps: number; rir: number | null }
  /** No session in progress: a link to start (or resume) it. */
  | { type: "start_session" };

/** Hỏi Forge's notes: how long one may be, and how many a user keeps. */
export const ASSISTANT_NOTES = { maxChars: 200, max: 20 } as const;
export type AssistantNote = { id: string; text: string; createdAt: string };

/** The session in progress, as the player sends it: what is done and what comes next. */
export type AssistantSession = {
  exercises: Array<{
    exerciseId: string;
    nameVi: string;
    done: number;
    sets: number;
    next: { loadKg: number | null; reps: [number, number] } | null;
  }>;
};

export type AssistantTurn = { role: "user" | "assistant"; text: string };

/** The language the app is in on the phone; the reply and the server's own lines follow it. */
export type AssistantLang = "vi" | "en";

export type AssistantRequest = {
  messages: AssistantTurn[];
  activeSession?: AssistantSession;
  /** Vietnamese when left out. */
  lang?: AssistantLang;
  /** Ẩn số is on: the reply speaks in words, not his figures. */
  hidden?: boolean;
};

export type AssistantReply = { reply: string; actions: AssistantAction[] };
