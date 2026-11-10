// Rest-timer beep, extracted from the Part 0 gym test page. One AudioContext for the whole app:
// iOS only lets a context start inside a tap, so it is created or resumed by unlockAudio() in a
// tap handler and reused by beep() when the rest ends outside any tap.

export type AudioStatus = AudioContextState | "unsupported" | `error:${string}`;
export type BeepResult =
  | "played"
  | "played_after_resume"
  | "no_context"
  | `not_played:${AudioContextState}`
  | `resume_error:${string}`;

const errName = (err: unknown) => (err as { name?: string } | null)?.name ?? "lỗi";

let ctx: AudioContext | null = null;
const listeners = new Set<(s: AudioStatus) => void>();
const emit = (s: AudioStatus) => {
  for (const cb of listeners) cb(s);
};

export function onAudioState(cb: (s: AudioStatus) => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

/** Creates or resumes the shared context. Call it only inside a tap (click, pointerup, touchend). */
export async function unlockAudio(): Promise<AudioStatus> {
  if (typeof AudioContext === "undefined") return "unsupported";
  if (!ctx) {
    try {
      const created = new AudioContext();
      // A context closeAudio() already dropped must not report into a newer screen.
      created.addEventListener("statechange", () => ctx === created && emit(created.state));
      ctx = created;
    } catch (err) {
      const status: AudioStatus = `error:${errName(err)}`;
      emit(status);
      return status;
    }
  }
  const c = ctx;
  try {
    await c.resume();
  } catch {}
  return c.state;
}

function play(c: AudioContext) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.4, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.8);
  osc.connect(gain).connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + 0.8);
}

/** Plays the beep; a context that is not running gets exactly one resume() outside a tap. */
export async function beep(): Promise<BeepResult> {
  const c = ctx;
  if (!c) return "no_context";
  if (c.state === "running") {
    play(c);
    return "played";
  }
  // Not a gesture, so this may be refused. Try anyway and report what really happened.
  try {
    await c.resume();
  } catch (err) {
    return `resume_error:${errName(err)}`;
  }
  // resume() changed the state; TS still narrows it from the check above.
  const state = c.state as AudioContextState;
  if (state !== "running") return `not_played:${state}`;
  play(c);
  return "played_after_resume";
}

/**
 * Two short buzzes with the beep, where the browser can (Android; Safari on iOS has no
 * navigator.vibrate, and a page that was never tapped is refused). False when nothing buzzed.
 */
export function buzz(): boolean {
  try {
    return navigator.vibrate?.([200, 100, 200]) ?? false;
  } catch {
    return false;
  }
}

/**
 * After a lock/unlock the context is suspended or interrupted: any touch re-arms it. On touch
 * screens only pointerup/touchend count as user activation (pointerdown does for mouse only);
 * resume() is idempotent, so listening to both is safe.
 */
export function installAudioRearm(): () => void {
  const rearm = () => {
    if (ctx && ctx.state !== "running") void unlockAudio();
  };
  document.addEventListener("pointerup", rearm);
  document.addEventListener("touchend", rearm);
  return () => {
    document.removeEventListener("pointerup", rearm);
    document.removeEventListener("touchend", rearm);
  };
}

export async function closeAudio(): Promise<void> {
  const c = ctx;
  ctx = null; // synchronously, so the next unlockAudio() starts a fresh context
  await c?.close().catch(() => {});
}
