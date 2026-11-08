import type { Reason } from "@forge/engine";
import { useSyncExternalStore } from "react";

export const HIDE_NUMBERS_KEY = "forge.hideNumbers"; // "1" = hidden

// Same-tab subscribers: the "storage" event only fires in other tabs.
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

// Read every time (no module cache), so a cleared storage is seen at once.
function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_NUMBERS_KEY) === "1";
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean) {
  try {
    if (hidden) localStorage.setItem(HIDE_NUMBERS_KEY, "1");
    else localStorage.removeItem(HIDE_NUMBERS_KEY);
  } catch {
    // Storage blocked: the toggle simply does not stick.
  }
  for (const l of listeners) l();
}

/** The "Ẩn số" switch, shared by every screen with numbers and remembered on this device. */
export function useHiddenNumbers(): [hidden: boolean, toggle: () => void] {
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);
  return [hidden, () => writeHidden(!readHidden())];
}

/** A number as shown on screen, or "•••" while numbers are hidden. */
export const shown = (text: string, hidden: boolean): string => (hidden ? "•••" : text);

/** Under Ẩn số, the sentences of a server text that quote the owner's figures go; the rest stays. */
export const withoutNumbers = (text: string) =>
  text
    .replace(/([.!?])\s+/g, "$1\n")
    .split("\n")
    .filter((s) => !/\d/.test(s))
    .join(" ");

/**
 * Reasons for WhySheet. Hidden: params are dropped, so `explain` leaves out every sentence that
 * carries the user's own numbers; fixed card text and citations stay. A protein ceiling keeps its
 * mark, masked, so a kidney user's card still leaves out the levels to reach.
 */
export const whyReasons = (reasons: Reason[], hidden: boolean): Reason[] =>
  hidden
    ? reasons.map(({ ruleId, params }) =>
        params?.ceiling === undefined ? { ruleId } : { ruleId, params: { ceiling: "•••" } },
      )
    : reasons;
