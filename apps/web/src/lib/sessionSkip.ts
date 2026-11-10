import { nextSlotKey, TEMPLATES, type TemplateKey } from "@forge/engine";
import { readCopy, saveCopy } from "./savedCopy.ts";

/**
 * "Bỏ qua buổi này": the session the queue offered (`from`) and the one offered in its place
 * (`to`). Sent with each request for the next session and the week (?slot=&from=); the server
 * drops it once its queue no longer offers `from`, and starting any session ends it (the queue
 * then goes on from the session done).
 * ponytail: kept on this phone only (localStorage, per user). Upgrade path: a column on programs.
 */
export type Skip = { from: string; to: string };

const NAME = "skip";

export const readSkip = (): Skip | null => {
  const skip = readCopy<Partial<Skip>>(NAME);
  return typeof skip?.from === "string" && typeof skip.to === "string"
    ? { from: skip.from, to: skip.to }
    : null;
};

/** Stores the skip; null takes it back. */
export const writeSkip = (skip: Skip | null): void => saveCopy(NAME, skip);

/** The query of a request that honours the skip: "slot=…&from=…", or "" with none. */
export const skipQuery = (skip: Skip | null): string =>
  skip ? new URLSearchParams({ slot: skip.to, from: skip.from }).toString() : "";

/** The slot after `slotKey` in the programme's order. */
export const slotAfter = (templateKey: TemplateKey, slotKey: string): string =>
  nextSlotKey({ templateKey, cycleSlotKey: slotKey, lastHeavySportEndedAt: null, now: new Date() })
    .slotKey;

/** The slots from `from` up to, not including, `to`, in the programme's order: what a skip passed over. */
export function slotsBetween(templateKey: TemplateKey, from: string, to: string): string[] {
  const out: string[] = [];
  const max = TEMPLATES[templateKey].slots.length;
  for (let key = from; key !== to && out.length < max; key = slotAfter(templateKey, key))
    out.push(key);
  return out;
}

/** A slot's name ("Thân trên A"), or its key when the programme has none by it. */
export const slotName = (templateKey: TemplateKey, slotKey: string): string =>
  TEMPLATES[templateKey].slots.find((s) => s.key === slotKey)?.nameVi ?? slotKey;

/**
 * The skip that passes over the session now shown (`shown`, offered by the queue as `offered`):
 * one further than the standing skip. Null when that would come back round to where it started.
 */
export function skipFurther(templateKey: TemplateKey, offered: string, shown: string): Skip | null {
  const to = slotAfter(templateKey, shown);
  return to === offered ? null : { from: offered, to };
}
