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
 */
export function RecordCelebration({
  text,
  onClose,
  bottom = "0px",
}: {
  text: string | null;
  onClose: () => void;
  /** Lifts the card above a fixed bottom bar, which it must never cover. */
  bottom?: string;
}) {
  useEffect(() => {
    if (text === null) return;
    const timer = setTimeout(onClose, SHOW_MS);
    return () => clearTimeout(timer);
  }, [text, onClose]);

  return (
    // Under the sheets (z-40): an open sheet covers the card, never the other way round.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-30 px-4 pb-2"
      style={{ bottom }}
    >
      {text !== null && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border-2 border-accent bg-white p-3 shadow-lg motion-safe:animate-record-pop">
          <p className="flex-1 font-semibold">{text}</p>
          <Button clear inline className="min-h-11 shrink-0" onClick={onClose}>
            Đóng
          </Button>
        </div>
      )}
    </div>
  );
}
