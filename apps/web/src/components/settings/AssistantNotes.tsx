import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { assistantNotesQueryOptions, deleteNote } from "../../data/assistantNotes.ts";
import { failureText } from "../../lib/api.ts";
import { t } from "../../lib/i18n.ts";
import { Section } from "../ui.tsx";

/**
 * "Forge đang nhớ": what he told Hỏi Forge to keep in mind, each with Xoá. Shown only when there
 * is something kept: notes are made in the chat ("nhớ giúp là tôi ngủ ngày"), never typed here.
 */
export function AssistantNotes() {
  const queryClient = useQueryClient();
  const notes = useQuery(assistantNotesQueryOptions).data?.notes;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!notes?.length) return null;

  async function remove(id: string) {
    setBusy(id);
    setError(null);
    try {
      await deleteNote(queryClient, id);
    } catch (err) {
      setError(failureText(err, t("Chưa xoá được.")));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Section
      id="forge-nho-title"
      title={t("Forge đang nhớ")}
      list
      footer={t("Những điều bạn dặn trong Hỏi Forge. Forge đọc lại mỗi lần trả lời bạn.")}
    >
      <div className="rows">
        {notes.map((n) => (
          <div key={n.id}>
            <div className="row">
              <span className="min-w-0 flex-1 py-1">{n.text}</span>
              <button
                type="button"
                aria-label={t("Xoá ghi chú “{text}”", { text: n.text })}
                className="press-dim min-h-11 shrink-0 px-1 text-destructive disabled:text-text-3"
                disabled={busy !== null}
                onClick={() => void remove(n.id)}
              >
                {t("Xoá")}
              </button>
            </div>
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 px-[calc(var(--margin)+16px)] t-foot text-destructive">
          {error}
        </p>
      )}
    </Section>
  );
}
