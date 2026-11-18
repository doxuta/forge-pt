import type { AssistantNote } from "@forge/engine";
import type { QueryClient } from "@tanstack/react-query";
import { api, postJson } from "../lib/api.ts";

type Notes = { notes: AssistantNote[] };
const KEY = ["assistant", "notes"] as const;

/** What Hỏi Forge keeps in mind about him, oldest first (Cài đặt lists them). Online only. */
export const assistantNotesQueryOptions = {
  queryKey: KEY,
  queryFn: () => api<Notes>("/api/assistant/notes"),
} as const;

/** Áp dụng on a note card: the server keeps it (once) and answers with the whole list. */
export async function saveNote(queryClient: QueryClient, text: string): Promise<void> {
  queryClient.setQueryData(KEY, await postJson<Notes>("/api/assistant/notes", { text }));
}

export async function deleteNote(queryClient: QueryClient, id: string): Promise<void> {
  queryClient.setQueryData(
    KEY,
    await api<Notes>(`/api/assistant/notes/${id}`, { method: "DELETE" }),
  );
}
