// Screen Wake Lock, extracted from the Part 0 gym test page. State is module-wide so the session
// screen and /thu-nghiem share one lock and one visibilitychange listener.

export type WakeState = "held" | "released" | "unsupported" | `refused:${string}`;

const errName = (err: unknown) => (err as { name?: string } | null)?.name ?? "lỗi";

let lock: WakeLockSentinel | null = null;
let pending = false;
// True between requestWakeLock and the release it returned; a lock arriving after that is dropped.
let wanted = false;
let notify: ((s: WakeState) => void) | undefined;

async function acquire(): Promise<void> {
  // One request at a time: two in flight would both pass the check and leak a lock.
  if (lock || pending) return;
  pending = true;
  try {
    const got = await navigator.wakeLock.request("screen");
    if (!wanted) return void got.release().catch(() => {});
    lock = got;
    notify?.("held");
    got.addEventListener("release", () => {
      // An old sentinel must not clear a newer lock.
      if (lock !== got) return;
      lock = null;
      notify?.("released");
    });
  } catch (err) {
    // e.g. NotAllowedError while the page is hidden or the battery is low.
    notify?.(`refused:${errName(err)}`);
  } finally {
    pending = false;
  }
}

// iOS releases the wake lock when the page is hidden; ask again when it is shown.
function onVisibility() {
  if (document.visibilityState === "visible" && wanted && !lock) void acquire();
}

function release(): void {
  wanted = false;
  notify = undefined;
  document.removeEventListener("visibilitychange", onVisibility);
  const held = lock;
  lock = null;
  void held?.release().catch(() => {});
}

/**
 * Keeps the screen on until the returned function is called. Never throws: failures are reported
 * through `onState`. Calling it again while a lock is held or requested sends no new request, and
 * any returned function releases the one shared lock.
 */
export async function requestWakeLock(onState?: (s: WakeState) => void): Promise<() => void> {
  if (!("wakeLock" in navigator)) {
    onState?.("unsupported");
    return () => {};
  }
  if (onState) notify = onState;
  if (!wanted) {
    wanted = true;
    document.addEventListener("visibilitychange", onVisibility);
  }
  await acquire();
  return release;
}
