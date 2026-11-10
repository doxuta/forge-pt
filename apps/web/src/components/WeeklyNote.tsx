import { NOTE_FALLBACK, NOTE_HIDDEN, type Reason } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { api } from "../lib/api.ts";
import { useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { MoreRow, Section } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

// Same shape as `WeeklyNote` in apps/api/src/routes/checkin.ts (web does not depend on @forge/api).
export type WeeklyNoteReply = { text: string; by: "ai" | "forge"; reasons: Reason[] };

export const noteQueryOptions = queryOptions({
  queryKey: ["checkin", "note"],
  queryFn: () => api<WeeklyNoteReply>("/api/checkin/note"),
});

/** Shown for the server's NOTE_FALLBACK (a Vietnamese key: through t()). */
const NO_NOTE = "Chưa có nhận xét cho tuần này.";

/** A speech bubble with two lines of text in it (SF Symbols' text.bubble). Decorative. */
function NoteGlyph({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M20.5 11.5c0 4.14-3.8 7.5-8.5 7.5a9.6 9.6 0 0 1-3.2-.54L4 20l1.3-3.7a6.9 6.9 0 0 1-1.8-4.8C3.5 7.36 7.3 4 12 4s8.5 3.36 8.5 7.5Z" />
      <path d="M8.5 10h7M8.5 13.5h4.5" />
    </svg>
  );
}

/**
 * This week's note under the calorie block. Shows nothing while loading or on an error, so the
 * check-in never waits for it. "Ẩn số" hides the AI note (it carries numbers); Forge's own
 * fallback has none and stays. The AI writes its note in Vietnamese on the server, so it is shown
 * as written in either language; Forge's fixed fallback goes through t().
 */
export function WeeklyNote() {
  const { data, isError } = useQuery(noteQueryOptions);
  const [hidden] = useHiddenNumbers();
  const [whyOpen, setWhyOpen] = useState(false);
  const titleId = useId();
  // A failed refresh hides the note too: it may have been written for facts that changed.
  if (isError || !data) return null;

  // The sheet sits outside the card, as in CheckinBlock. The glyph is in the calorie green: the
  // note speaks about this week's calorie check-in.
  return (
    <>
      <Section id={titleId} title={t("Nhận xét tuần")}>
        <div className="rows">
          <div className="flex gap-3 p-4">
            <NoteGlyph className="size-[22px] shrink-0 text-nutrition" />
            <p className="min-w-0 flex-1 t-body">
              {data.by === "ai"
                ? hidden
                  ? t(NOTE_HIDDEN)
                  : data.text
                : // The server's fallback sends the reader to a row of the card above; the row
                  // right under this line opens the same reasons, so the short line is enough.
                  t(data.text === NOTE_FALLBACK ? NO_NOTE : data.text)}
            </p>
          </div>
          <MoreRow onClick={() => setWhyOpen(true)}>{t("Tìm hiểu thêm về nhận xét tuần")}</MoreRow>
        </div>
      </Section>
      {whyOpen && (
        <WhySheet reasons={whyReasons(data.reasons, hidden)} onClose={() => setWhyOpen(false)} />
      )}
    </>
  );
}
