import { exerciseById } from "@forge/content";
import { formatNumberVi } from "@forge/engine";
import { Button } from "konsta/react";
import { useEffect } from "react";
import type { SessionRecord } from "../data/db.ts";

const SHOW_MS = 6000;

// e1RM is an estimate (93.333…), shown to 0.1 kg; loads are what the user typed, shown as-is.
const e1rmKg = (v: number) => formatNumberVi(Math.round(v * 10) / 10);

/** "{name} — {new} (trước {old})" in the record's own unit. */
export function recordLine(r: SessionRecord): string {
  const name = exerciseById(r.exerciseId)?.nameVi ?? r.exerciseId;
  switch (r.kind) {
    case "e1rm":
      return `${name} — sức mạnh ước tính ${e1rmKg(r.value)} kg (trước ${e1rmKg(r.previous)} kg)`;
    case "load":
      return `${name} — ${formatNumberVi(r.value)} kg (trước ${formatNumberVi(r.previous)} kg)`;
    case "reps":
      return `${name} — ${r.value} lần (trước ${r.previous} lần)`;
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
        <div className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-card px-3 py-1 shadow-lg motion-safe:animate-record-pop">
          <p className="flex-1 text-[15px] leading-5 font-semibold">{text}</p>
          <Button
            rounded
            clear
            inline
            className="pointer-events-auto min-h-11 shrink-0"
            onClick={onClose}
          >
            Đóng
          </Button>
        </div>
      )}
    </div>
  );
}
