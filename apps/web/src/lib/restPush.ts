import { api, putJson } from "./api.ts";

// A screen being watched this close to the end is its own signal: the ask is taken back.
const WATCHED_MS = 3000;
const quiet = () => {};

/**
 * "Hết giờ nghỉ" for a locked phone: iOS stops the page between two sets, so the beep never
 * comes. Asks the server to push at `endsAt` (routes/rest-push.ts) and returns the function that
 * takes the ask back: call it when the rest is skipped or the next set starts. A screen still
 * being watched three seconds before the end takes it back by itself; a locked phone runs no
 * timer, so its ask stands. Nothing happens where notifications are off, or offline.
 */
export function armRestPush(sessionId: string, endsAt: number): () => void {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return quiet;
  const left = endsAt - Date.now();
  if (left <= WATCHED_MS) return quiet;
  const asked = putJson("/api/push/rest", { endsAt, sessionId }).catch(quiet);
  let standing = true;
  const takeBack = () => {
    if (!standing) return;
    standing = false;
    // After the ask has landed, so the two can never arrive the other way round.
    void asked.then(() => api("/api/push/rest", { method: "DELETE" })).catch(quiet);
  };
  const watched = setTimeout(() => {
    if (document.visibilityState === "visible") takeBack();
  }, left - WATCHED_MS);
  return () => {
    clearTimeout(watched);
    takeBack();
  };
}
