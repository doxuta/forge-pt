import { exerciseById } from "@forge/content";
import { useEffect } from "react";
import type { SessionRecord } from "../data/db.ts";
import { exName, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { kgText } from "../lib/sessionView.ts";
import { XIcon } from "./icons.tsx";

const SHOW_MS = 6000;

/** "{name} — {new} (trước {old})" in the record's own unit; e1RM (93,333…) shows to 0,1 kg. */
export function recordLine(r: SessionRecord): string {
  const name = exName(exerciseById(r.exerciseId), r.exerciseId);
  switch (r.kind) {
    case "e1rm":
      return t("{name} — sức mạnh ước tính {kg} kg (trước {was} kg)", {
        name,
        kg: numberVi(r.value),
        was: numberVi(r.previous),
      });
    case "load":
      // A real lifted load: every decimal as typed (31,25), not rounded like the estimate.
      return t("{name} — {kg} kg (trước {was} kg)", {
        name,
        kg: kgText(r.value),
        was: kgText(r.previous),
      });
    case "reps":
      return t("{name} — {n} lần (trước {was} lần)", { name, n: r.value, was: r.previous });
    case "seconds":
      return t("{name} — {n} giây (trước {was} giây)", { name, n: r.value, was: r.previous });
  }
}

/**
 * A new personal best, announced politely. The live region stays mounted so VoiceOver hears the
 * text when it appears; the card hides itself after 6 s. `onClose` must be stable.
 *
 * At the top of the screen, away from the next set's inputs just above the bottom bar, and
 * tap-through except Đóng, so it never holds up the workout. z-20: under the fixed bar (z-30),
 * whose layer holds the Dừng khẩn cấp sheet, and under the page's sheets (z-40), so any open
 * sheet covers the card, never the other way round.
 */
export function RecordCelebration({ text, onClose }: { text: string | null; onClose: () => void }) {
  useEffect(() => {
    if (text === null) return;
    const timer = setTimeout(onClose, SHOW_MS);
    return () => clearTimeout(timer);
  }, [text, onClose]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] z-20 px-4"
    >
      {text !== null && (
        <div className="glass flex min-h-12 items-center gap-2 rounded-full py-1 pr-1 pl-5 record-pop">
          <p className="flex-1 t-sub font-semibold">{text}</p>
          <button
            type="button"
            aria-label={t("Đóng")}
            className="press-dim pointer-events-auto flex size-11 shrink-0 items-center justify-center text-text-2"
            onClick={onClose}
          >
            <XIcon className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
