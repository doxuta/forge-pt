/**
 * Seconds of rest left, computed from timestamps so a locked or throttled phone cannot drift.
 * Rounds up: the display only reads 0 once the rest is really over, never while time remains.
 * Clamped to [0, restSec], so a clock that moves backwards cannot show more than the full rest.
 */
export function remainingSec(startedAtMs: number, restSec: number, nowMs: number): number {
  const leftMs = startedAtMs + restSec * 1000 - nowMs;
  return Math.min(restSec, Math.max(0, Math.ceil(leftMs / 1000)));
}

/** "1:30", "0:05", "10:00": the rest as the Clock app's timer shows it. */
export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
