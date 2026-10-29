import { NOTE_HIDDEN, type Reason } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Card } from "konsta/react";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
import { useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { WhySheet } from "./WhySheet.tsx";

// Same shape as `WeeklyNote` in apps/api/src/routes/checkin.ts (web does not depend on @forge/api).
export type WeeklyNoteReply = { text: string; by: "ai" | "forge"; reasons: Reason[] };

export const noteQueryOptions = queryOptions({
  queryKey: ["checkin", "note"],
  queryFn: () => api<WeeklyNoteReply>("/api/checkin/note"),
});

/**
 * This week's note under the calorie block. Shows nothing while loading or on an error, so the
 * check-in never waits for it. "Ẩn số" hides the AI note (it carries numbers); Forge's own
 * fallback has none and stays.
 */
export function WeeklyNote() {
  const { data, isError } = useQuery(noteQueryOptions);
  const [hidden] = useHiddenNumbers();
  const [whyOpen, setWhyOpen] = useState(false);
  // A failed refresh hides the note too: it may have been written for facts that changed.
  if (isError || !data) return null;

  // The sheet sits outside the card, as in CheckinBlock (Konsta's Block traps its z-index).
  return (
    <>
      <Card raised>
        <section aria-label="Nhận xét tuần" className="space-y-2">
          <h2 className="text-lg font-semibold">Nhận xét tuần</h2>
          <p>{hidden && data.by === "ai" ? NOTE_HIDDEN : data.text}</p>
          <button type="button" className={LINK_BUTTON} onClick={() => setWhyOpen(true)}>
            Vì sao?
          </button>
        </section>
      </Card>
      {whyOpen && (
        <WhySheet reasons={whyReasons(data.reasons, hidden)} onClose={() => setWhyOpen(false)} />
      )}
    </>
  );
}
